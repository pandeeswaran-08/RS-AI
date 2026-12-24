import { formatBytes } from '@/lib/utils';
import type {
  DatasetAnalysisResult,
  DatasetClusterStat,
  DatasetFormat,
  DatasetGeneStat,
  DatasetPreview,
  DatasetSpatialSeries,
  DatasetStatus,
  ProjectStatus,
  Publication,
  ResearchProject,
  SpatialDataset,
} from '@/types';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/$/, '') ||
  'https://rs-ai-g4cx.onrender.com/api/v1';

const TOKEN_STORAGE_KEY = 'spatialbioai_access_token';
const PREVIEW_MODE_KEY = 'spatialbioai_preview_mode';

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface ApiUser {
  id: number;
  full_name: string;
  email: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthTokenPayload {
  access_token: string;
  token_type: string;
  user: ApiUser;
}

export interface ApiProject {
  id: number;
  user_id: number;
  project_name: string;
  description: string;
  research_objective: string;
  tissue_type: string;
  organism: string;
  research_context: string;
  status: ProjectStatus;
  created_at: string;
  updated_at: string;
}

export interface ApiDataset {
  id: number;
  project_id: number;
  dataset_name: string;
  file_format: DatasetFormat;
  file_size: number;
  tissue_type: string;
  organism: string;
  processing_status: DatasetStatus;
  created_at: string;
}

export interface UploadDatasetResponse {
  dataset: ApiDataset;
  inspection: Record<string, unknown>;
}

export interface ApiPublication {
  id: number;
  pmid: string | null;
  doi: string | null;
  title: string;
  authors: string;
  abstract: string;
  journal: string;
  publication_year: number | null;
  publication_date: string;
  source: string;
  source_url: string | null;
  tissue_tags: string;
  organism_tags: string;
  cell_type_tags: string;
  is_open_access: boolean;
  created_at: string;
}

export interface ApiLiteratureSearchData {
  publications: ApiPublication[];
  source_counts: Record<string, number>;
  warnings: string[];
  used_cache_fallback: boolean;
}

export interface ApiEvidenceChunk {
  chunk_id: number;
  publication_id: number;
  chunk_index: number;
  chunk_text: string;
  title: string;
  pmid: string | null;
  doi: string | null;
  source_url: string | null;
  relevance_score: number;
}

export interface ApiRAGQueryData {
  query_id: number;
  retrieved_publications: ApiPublication[];
  evidence_chunks: ApiEvidenceChunk[];
  relevance_scores: Record<number, number>;
  source_references: Array<Record<string, unknown>>;
  grounded_summary: string;
  used_llm: boolean;
  used_cache_fallback: boolean;
  warnings: string[];
}

export interface ApiAgentRun {
  id: number;
  project_id: number;
  research_query_id: number | null;
  dataset_id: number | null;
  status: string;
  current_agent: string | null;
  execution_summary: string | null;
  error_message: string | null;
  started_at: string;
  created_at: string;
  completed_at: string | null;
}

export interface ApiAgentOutput {
  id: number;
  agent_run_id: number;
  agent_name: string;
  output_type: string;
  output_json: string;
  execution_status: string;
  created_at: string;
}

export interface ApiEvidenceRecord {
  id: number;
  agent_run_id: number;
  publication_id: number;
  chunk_id: number;
  evidence_type: string;
  relevance_score: number;
  claim_text: string;
  supporting_text: string;
  created_at: string;
}

export interface ApiAgentRunExecutionData {
  run: ApiAgentRun;
  query_id: number;
  research_summary: Record<string, unknown>;
  citation_report: Record<string, unknown>;
  execution_logs: string[];
  warnings: string[];
}

export interface ApiResearchSummaryData {
  query_id: number;
  question: string;
  agent_run_id: number | null;
  status: string;
  summary: Record<string, unknown>;
  citation_validation: Record<string, unknown> | null;
}

export interface ApiResearchQueryRecord {
  query_id: number;
  project_id: number;
  project_name: string;
  question: string;
  status: string;
  agent_run_id: number | null;
  linked_citations: number;
  created_at: string;
}

export interface ApiReportSection {
  id: string;
  number: number;
  title: string;
  content: string;
  highlights?: Array<{ label: string; value: string }>;
}

export interface ApiResearchReport {
  id: number;
  project_id: number;
  project_name: string;
  report_title: string;
  report_status: 'Draft' | 'In Review' | 'Finalized';
  dataset_name: string;
  author: string;
  word_count: number;
  citation_count: number;
  sections: ApiReportSection[];
  created_at: string;
}

export function mapApiReportToModel(
  rep: ApiResearchReport,
): import('@/types').ResearchReport {
  return {
    id: String(rep.id),
    title: rep.report_title,
    projectId: String(rep.project_id),
    projectName: rep.project_name,
    datasetName: rep.dataset_name || 'Literature-Grounded Synthesis',
    generatedAt: rep.created_at.slice(0, 10),
    status: rep.report_status,
    author: rep.author || 'Lead Researcher',
    wordCount: rep.word_count,
    citationCount: rep.citation_count,
    sections: rep.sections ?? [],
  };
}

export function mapApiPublicationToModel(
  pub: ApiPublication,
  relevanceScore?: number,
): Publication {
  const tags = [
    ...pub.tissue_tags.split(','),
    ...pub.organism_tags.split(','),
    ...pub.cell_type_tags.split(','),
  ]
    .map((s) => s.trim())
    .filter(Boolean);
  const doiText = pub.doi
    ? `DOI: ${pub.doi}`
    : pub.pmid
      ? `PMID: ${pub.pmid}`
      : pub.source;
  const pct =
    relevanceScore !== undefined
      ? Math.max(10, Math.min(99, Math.round(relevanceScore * 100)))
      : 82;

  return {
    id: String(pub.id),
    title: pub.title,
    authors: pub.authors
      ? pub.authors.split(',').map((a) => a.trim()).filter(Boolean)
      : ['Unknown authors'],
    year: pub.publication_year ?? 2024,
    journal: pub.journal || pub.source || 'Indexed Literature',
    abstract: pub.abstract || 'No abstract text provided by metadata index.',
    doiLabel: doiText,
    sourceUrl:
      pub.source_url ||
      (pub.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pub.pmid}/` : '#'),
    relevanceScore: pct,
    evidenceTags: tags.length > 0 ? Array.from(new Set(tags)).slice(0, 6) : [pub.source],
    keyFinding: pub.abstract
      ? pub.abstract.split(/(?<=[.!?])\s+/)[0] ?? pub.abstract.slice(0, 220)
      : pub.title,
    citedByAgents: ['Literature', 'Validation'],
  };
}

export interface ApiDatasetPreviewResponse {
  dataset: ApiDataset;
  available_on_disk: boolean;
  preview: Record<string, unknown>;
}

export interface ApiDatasetAnalysisResponse {
  dataset: ApiDataset;
  analysis: Record<string, unknown>;
}

const LOCAL_PALETTE = [
  '#0E1F2F',
  '#0D9488',
  '#3B6998',
  '#2A9D8F',
  '#D97706',
  '#6366F1',
  '#DC2626',
  '#475569',
];

export function mapRawAnalysisToResult(raw: Record<string, unknown> | undefined): DatasetAnalysisResult {
  const payload = raw ?? {};
  const rawGenes = Array.isArray(payload.genes) ? payload.genes : [];
  const rawClusters = Array.isArray(payload.clusters) ? payload.clusters : [];
  const rawPts = Array.isArray(payload.spatial_points) ? payload.spatial_points : [];
  const rawCo = Array.isArray(payload.co_occurrence) ? payload.co_occurrence : [];
  const rawHeat = payload.heatmap as
    | { clusters?: unknown[]; genes?: unknown[]; z_matrix?: unknown[] }
    | undefined;

  const genes: DatasetGeneStat[] = rawGenes.map((g) => {
    const item = g as Record<string, unknown>;
    return {
      symbol: String(item.symbol ?? ''),
      meanValue: Number(item.mean_value ?? 0),
      expressingPct: Number(item.expressing_pct ?? 0),
      minVal: Number(item.min_val ?? 0),
      maxVal: Number(item.max_val ?? 0),
      distribution: Array.isArray(item.distribution)
        ? item.distribution.map((v) => Number(v))
        : [],
    };
  });

  const clusters: DatasetClusterStat[] = rawClusters.map((c, idx) => {
    const item = c as Record<string, unknown>;
    return {
      name: String(item.name ?? `Cluster ${idx + 1}`),
      count: Number(item.count ?? 0),
      percentage: Number(item.percentage ?? 0),
      color: String(item.color ?? LOCAL_PALETTE[idx % LOCAL_PALETTE.length]),
    };
  });

  const spatialPoints: DatasetSpatialSeries[] = rawPts.map((s, idx) => {
    const item = s as Record<string, unknown>;
    const rawExpr = item.expr as Record<string, unknown> | undefined;
    const expr: Record<string, number[]> | undefined = rawExpr
      ? Object.fromEntries(
          Object.entries(rawExpr).map(([k, v]) => [
            k,
            Array.isArray(v) ? v.map(Number) : [],
          ]),
        )
      : undefined;
    return {
      name: String(item.name ?? `Cluster ${idx + 1}`),
      color: String(item.color ?? LOCAL_PALETTE[idx % LOCAL_PALETTE.length]),
      x: Array.isArray(item.x) ? item.x.map(Number) : [],
      y: Array.isArray(item.y) ? item.y.map(Number) : [],
      text: Array.isArray(item.text) ? item.text.map(String) : [],
      expr,
    };
  });

  return {
    processed: Boolean(payload.processed),
    isTabular: Boolean(payload.is_tabular),
    analyzedRows: Number(payload.analyzed_rows ?? 0),
    analyzedGenesCount: Number(payload.analyzed_genes_count ?? 0),
    spatialCoordinatesFound: Boolean(payload.spatial_coordinates_found),
    cellLabelColumn:
      typeof payload.cell_label_column === 'string' ? payload.cell_label_column : null,
    genes,
    clusters,
    heatmap:
      rawHeat && Array.isArray(rawHeat.genes) && Array.isArray(rawHeat.clusters)
        ? {
            clusters: rawHeat.clusters.map(String),
            genes: rawHeat.genes.map(String),
            zMatrix: Array.isArray(rawHeat.z_matrix)
              ? rawHeat.z_matrix.map((row) =>
                  Array.isArray(row) ? row.map(Number) : [],
                )
              : [],
          }
        : undefined,
    spatialPoints,
    coOccurrence: rawCo.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        pair: String(row.pair ?? ''),
        zScore: String(row.z_score ?? '0.00'),
        interaction: String(row.interaction ?? 'Neutral'),
      };
    }),
    summaryNote: String(payload.summary_note ?? 'Dataset inspection complete.'),
  };
}

export function mapRawInspectionToPreview(
  availableOnDisk: boolean,
  raw: Record<string, unknown> | undefined,
): DatasetPreview {
  const payload = raw ?? {};
  const dims = payload.dimensions as
    | { rows?: number; columns?: number; entries?: number }
    | undefined;
  const img = payload.image_info as
    | { width?: number; height?: number; bits_per_sample?: number; samples_per_pixel?: number }
    | undefined;

  return {
    availableOnDisk,
    headerVerified: Boolean(payload.header_verified),
    summaryNote: typeof payload.summary_note === 'string' ? payload.summary_note : undefined,
    columns: Array.isArray(payload.columns)
      ? payload.columns.map(String)
      : Array.isArray(payload.sample_columns)
        ? payload.sample_columns.map(String)
        : undefined,
    rows: Array.isArray(payload.rows)
      ? payload.rows.map((r) => (Array.isArray(r) ? r.map(String) : [String(r)]))
      : undefined,
    totalRows: typeof payload.total_rows === 'number' ? payload.total_rows : undefined,
    totalRowsTruncated: Boolean(payload.total_rows_truncated),
    dimensions:
      dims && typeof dims.rows === 'number' && typeof dims.columns === 'number'
        ? { rows: dims.rows, columns: dims.columns, entries: dims.entries }
        : undefined,
    imageInfo: img
      ? {
          width: img.width,
          height: img.height,
          bitsPerSample: img.bits_per_sample,
          samplesPerPixel: img.samples_per_pixel,
        }
      : undefined,
    detectedCellTypes: Array.isArray(payload.detected_cell_types)
      ? payload.detected_cell_types.map(String)
      : undefined,
    spatialColumns: Array.isArray(payload.spatial_columns)
      ? payload.spatial_columns.map(String)
      : undefined,
    container: typeof payload.container === 'string' ? payload.container : undefined,
  };
}

function detectDelimiter(headerLine: string): string {
  const candidates = [',', '\t', ';', '|'];
  let best = ',';
  let bestCount = 0;
  for (const delim of candidates) {
    const count = headerLine.split(delim).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function parseCsvLine(line: string, delimiter = ','): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export async function readLocalFilePreview(
  file: File,
  extension: DatasetFormat,
): Promise<DatasetPreview> {
  if (extension === '.csv') {
    const rawText = (await file.slice(0, 65536).text()).replace(/^\uFEFF/, '');
    const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const delimiter = lines[0] ? detectDelimiter(lines[0]) : ',';
    const columns = lines[0] ? parseCsvLine(lines[0], delimiter).slice(0, 30) : [];
    const rows = lines.slice(1, 21).map((line) => parseCsvLine(line, delimiter).slice(0, 20));
    const cellIdx = columns.findIndex((c) =>
      ['cell_type', 'celltype', 'cluster', 'annotation', 'cell_label'].some((h) =>
        c.toLowerCase().includes(h),
      ),
    );
    const detectedCellTypes =
      cellIdx >= 0
        ? Array.from(
            new Set(
              lines
                .slice(1, 200)
                .map((l) => parseCsvLine(l, delimiter)[cellIdx]?.trim())
                .filter((v): v is string => Boolean(v && !['na', 'nan', 'none'].includes(v.toLowerCase()))),
            ),
          ).slice(0, 20)
        : [];
    return {
      availableOnDisk: true,
      headerVerified: columns.length > 0,
      columns,
      rows,
      totalRows: Math.max(0, lines.length - 1),
      totalRowsTruncated: file.size > 65536,
      detectedCellTypes,
      summaryNote: `Parsed ${columns.length} column(s) and ${Math.max(0, lines.length - 1)}${
        file.size > 65536 ? '+' : ''
      } sampled row(s) locally.`,
    };
  }

  if (extension === '.mtx') {
    const text = await file.slice(0, 32768).text();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const banner = lines[0] ?? '';
    let dimensions: { rows: number; columns: number; entries?: number } | undefined;
    const rows: string[][] = [];
    for (const line of lines) {
      if (line.startsWith('%')) continue;
      const parts = line.split(/\s+/);
      if (!dimensions && parts.length >= 3 && parts.slice(0, 3).every((p) => /^\d+$/.test(p))) {
        dimensions = {
          rows: Number(parts[0]),
          columns: Number(parts[1]),
          entries: Number(parts[2]),
        };
        continue;
      }
      if (parts.length >= 2 && rows.length < 20) {
        rows.push(parts.slice(0, 3));
      }
    }
    return {
      availableOnDisk: true,
      headerVerified: banner.includes('MatrixMarket') || Boolean(dimensions),
      dimensions,
      columns: rows.length > 0 ? ['Row Index', 'Column Index', 'Value'] : undefined,
      rows,
      summaryNote: dimensions
        ? `MatrixMarket sparse matrix (${dimensions.rows} × ${dimensions.columns}, ${dimensions.entries ?? 0} nonzero).`
        : 'MatrixMarket file inspected locally.',
    };
  }

  const headBuffer = await file.slice(0, 64).arrayBuffer();
  const bytes = new Uint8Array(headBuffer);
  if (extension === '.h5ad') {
    const hdf5Sig = [0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a];
    const isHdf5 = hdf5Sig.every((b, idx) => bytes[idx] === b);
    return {
      availableOnDisk: true,
      headerVerified: isHdf5,
      container: isHdf5 ? 'HDF5' : 'Custom/Text Preview',
      summaryNote: isHdf5
        ? `Verified HDF5 AnnData container (${formatBytes(file.size)}).`
        : 'Local .h5ad file checked without HDF5 binary signature.',
    };
  }

  const isLe = bytes[0] === 0x49 && bytes[1] === 0x49;
  const isBe = bytes[0] === 0x4d && bytes[1] === 0x4d;
  return {
    availableOnDisk: true,
    headerVerified: isLe || isBe,
    container: isLe || isBe ? 'TIFF Image' : 'Unrecognized TIFF header',
    summaryNote: isLe || isBe ? 'TIFF header verified locally.' : 'Unrecognized TIFF header.',
  };
}

export async function analyzeLocalDatasetFile(
  file: File,
  extension: DatasetFormat,
): Promise<DatasetAnalysisResult> {
  if (extension !== '.csv') {
    const preview = await readLocalFilePreview(file, extension);
    const dims = preview.dimensions;
    return {
      processed: preview.headerVerified,
      isTabular: false,
      analyzedRows: dims?.rows ?? 0,
      analyzedGenesCount: dims?.columns ?? 0,
      spatialCoordinatesFound: false,
      genes: [],
      clusters: dims
        ? [
            {
              name: 'MatrixMarket Nonzero Entries',
              count: dims.entries ?? 0,
              percentage: 100,
              color: '#0D9488',
            },
          ]
        : [],
      spatialPoints: [],
      coOccurrence: [],
      summaryNote: preview.summaryNote ?? 'Local dataset inspected.',
    };
  }

  const rawText = (await file.slice(0, 5 * 1024 * 1024).text()).replace(/^\uFEFF/, '');
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      processed: false,
      isTabular: true,
      analyzedRows: 0,
      analyzedGenesCount: 0,
      spatialCoordinatesFound: false,
      genes: [],
      clusters: [],
      spatialPoints: [],
      coOccurrence: [],
      summaryNote: 'CSV contains no data rows to process.',
    };
  }

  const delim = detectDelimiter(lines[0]);
  const columns = parseCsvLine(lines[0], delim);
  const lowerCols = columns.map((c) => c.toLowerCase().trim());

  const findCoord = (keys: string[]) => {
    for (const k of keys) {
      const idx = lowerCols.indexOf(k);
      if (idx >= 0) return idx;
    }
    return lowerCols.findIndex((col) =>
      keys.some((k) => col.endsWith(`_${k}`) || col.startsWith(`${k}_`)),
    );
  };

  const xIdx = findCoord(['x', 'coord_x', 'spatial_x', 'pxl_col', 'imagecol']);
  const yIdx = findCoord(['y', 'coord_y', 'spatial_y', 'pxl_row', 'imagerow']);
  const labelIdx = lowerCols.findIndex((c) =>
    ['cell_type', 'celltype', 'cell_label', 'cluster', 'leiden', 'louvain', 'annotation', 'region'].some(
      (h) => c.includes(h),
    ),
  );

  const excluded = new Set<number>(
    [xIdx, yIdx, labelIdx].filter((i) => i >= 0),
  );
  lowerCols.forEach((c, i) => {
    if (['barcode', 'spot_id', 'cell_id', 'unnamed', 'index'].some((k) => c.includes(k))) {
      excluded.add(i);
    }
  });

  const dataRows = lines.slice(1, 20001).map((l) => parseCsvLine(l, delim));
  const geneIndices: number[] = [];
  for (let i = 0; i < columns.length && geneIndices.length < 24; i++) {
    if (excluded.has(i)) continue;
    let validNum = 0;
    const checkN = Math.min(20, dataRows.length);
    for (let r = 0; r < checkN; r++) {
      const n = Number(dataRows[r]?.[i]);
      if (dataRows[r]?.[i] !== '' && Number.isFinite(n)) validNum++;
    }
    if (validNum >= Math.max(1, Math.min(3, checkN))) {
      geneIndices.push(i);
    }
  }

  const clusterCounts = new Map<string, number>();
  const clusterRows = new Map<string, number[][]>();
  const geneDist = new Map<number, number[]>();
  const geneSum = new Map<number, number>();
  const geneNonzero = new Map<number, number>();
  const geneMin = new Map<number, number>();
  const geneMax = new Map<number, number>();

  const ptsByCluster = new Map<
    string,
    { x: number[]; y: number[]; text: string[]; expr: Record<string, number[]> }
  >();
  const heatGenesLocal = geneIndices.slice(0, 10);
  const ptStride = Math.max(1, Math.floor(dataRows.length / 900));
  const valStride = Math.max(1, Math.floor(dataRows.length / 350));

  for (let r = 0; r < dataRows.length; r++) {
    const row = dataRows[r];
    const label =
      labelIdx >= 0 && row[labelIdx]?.trim() ? row[labelIdx].trim() : 'Observed Spots';
    clusterCounts.set(label, (clusterCounts.get(label) ?? 0) + 1);

    for (const gIdx of geneIndices) {
      const rawVal = row[gIdx];
      const num = rawVal !== undefined && rawVal !== '' ? Number(rawVal) : NaN;
      if (!Number.isFinite(num)) continue;
      geneSum.set(gIdx, (geneSum.get(gIdx) ?? 0) + num);
      if (num > 0) geneNonzero.set(gIdx, (geneNonzero.get(gIdx) ?? 0) + 1);
      if (!geneMin.has(gIdx) || num < (geneMin.get(gIdx) ?? 0)) geneMin.set(gIdx, num);
      if (!geneMax.has(gIdx) || num > (geneMax.get(gIdx) ?? 0)) geneMax.set(gIdx, num);
      if (r % valStride === 0) {
        const arr = geneDist.get(gIdx) ?? [];
        if (arr.length < 350) {
          arr.push(Number(num.toFixed(4)));
          geneDist.set(gIdx, arr);
        }
      }
      const perCluster = clusterRows.get(label) ?? Array.from({ length: geneIndices.length }, () => []);
      perCluster[geneIndices.indexOf(gIdx)].push(num);
      clusterRows.set(label, perCluster);
    }

    if (xIdx >= 0 && yIdx >= 0 && r % ptStride === 0) {
      const xv = Number(row[xIdx]);
      const yv = Number(row[yIdx]);
      if (Number.isFinite(xv) && Number.isFinite(yv)) {
        const grp = ptsByCluster.get(label) ?? {
          x: [],
          y: [],
          text: [],
          expr: Object.fromEntries(heatGenesLocal.map((hg) => [columns[hg], []])),
        };
        grp.x.push(Number(xv.toFixed(3)));
        grp.y.push(Number(yv.toFixed(3)));
        grp.text.push(`${label}<br>${row[0] || `Row ${r + 1}`} (${xv.toFixed(1)}, ${yv.toFixed(1)})`);
        for (const hg of heatGenesLocal) {
          const val = Number(row[hg]);
          grp.expr[columns[hg]].push(Number.isFinite(val) ? Number(val.toFixed(3)) : 0);
        }
        ptsByCluster.set(label, grp);
      }
    }
  }

  const totalRows = dataRows.length;
  const sortedClusters = Array.from(clusterCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  const clusters: DatasetClusterStat[] = sortedClusters.map(([name, count], idx) => ({
    name,
    count,
    percentage: Number(((count / Math.max(1, totalRows)) * 100).toFixed(2)),
    color: LOCAL_PALETTE[idx % LOCAL_PALETTE.length],
  }));

  const genes: DatasetGeneStat[] = geneIndices.map((gIdx) => ({
    symbol: columns[gIdx],
    meanValue: Number(((geneSum.get(gIdx) ?? 0) / Math.max(1, totalRows)).toFixed(4)),
    expressingPct: Number((((geneNonzero.get(gIdx) ?? 0) / Math.max(1, totalRows)) * 100).toFixed(1)),
    minVal: Number((geneMin.get(gIdx) ?? 0).toFixed(4)),
    maxVal: Number((geneMax.get(gIdx) ?? 0).toFixed(4)),
    distribution: geneDist.get(gIdx) ?? [],
  }));

  const heatClusters = clusters.map((c) => c.name);
  const heatGenes = geneIndices.slice(0, 10);
  const zMatrix: number[][] = heatGenes.map((gIdx) => {
    const pos = geneIndices.indexOf(gIdx);
    const means = heatClusters.map((cl) => {
      const vals = clusterRows.get(cl)?.[pos] ?? [];
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    });
    const avg = means.reduce((a, b) => a + b, 0) / Math.max(1, means.length);
    const variance = means.reduce((acc, m) => acc + (m - avg) ** 2, 0) / Math.max(1, means.length);
    const std = variance > 1e-9 ? Math.sqrt(variance) : 1;
    return means.map((m) => Number(((m - avg) / std).toFixed(3)));
  });

  const spatialPoints: DatasetSpatialSeries[] = clusters
    .filter((c) => ptsByCluster.has(c.name))
    .map((c) => {
      const grp = ptsByCluster.get(c.name)!;
      return {
        name: c.name,
        color: c.color,
        x: grp.x,
        y: grp.y,
        text: grp.text,
        expr: grp.expr,
      };
    });

  return {
    processed: true,
    isTabular: true,
    analyzedRows: totalRows,
    analyzedGenesCount: genes.length,
    spatialCoordinatesFound: spatialPoints.length > 0,
    cellLabelColumn: labelIdx >= 0 ? columns[labelIdx] : null,
    genes,
    clusters,
    heatmap: {
      clusters: heatClusters,
      genes: heatGenes.map((g) => columns[g]),
      zMatrix,
    },
    spatialPoints,
    coOccurrence: [],
    summaryNote: `Processed ${totalRows} rows across ${genes.length} numeric feature(s) and ${clusters.length} cluster group(s).`,
  };
}

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'REQUEST_ERROR') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getPreviewModeFlag(): boolean {
  return window.localStorage.getItem(PREVIEW_MODE_KEY) === 'true';
}

export function setPreviewModeFlag(enabled: boolean): void {
  if (enabled) {
    window.localStorage.setItem(PREVIEW_MODE_KEY, 'true');
  } else {
    window.localStorage.removeItem(PREVIEW_MODE_KEY);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiClientError(
      'Unable to reach workspace service. Please verify the backend is online (free-tier Render instances may take ~30s to wake up).',
      0,
      'NETWORK_ERROR',
    );
  }

  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    throw new ApiClientError(
      json?.message ?? `Request failed (${response.status})`,
      response.status,
      json?.error?.code ?? 'REQUEST_ERROR',
    );
  }

  return json.data as T;
}

export function mapApiProjectToModel(
  p: ApiProject,
  datasets: ApiDataset[] = [],
  leadName = 'Researcher',
): ResearchProject {
  const linkedCount = datasets.filter((d) => d.project_id === p.id).length;
  return {
    id: String(p.id),
    name: p.project_name,
    description: p.description || 'Spatial transcriptomics research cohort.',
    objective: p.research_objective || 'Characterize tissue microenvironment architecture.',
    tissueType: p.tissue_type,
    organism: p.organism,
    diseaseContext: p.research_context || 'Research Cohort',
    datasetCount: linkedCount,
    analysisCount: 0,
    createdAt: p.created_at.slice(0, 10),
    updatedAt: p.updated_at.slice(0, 10),
    status: p.status,
    leadInvestigator: leadName,
    tags: [p.tissue_type.split(' ')[0] || 'Spatial', p.organism.split(' ')[0] || 'Cohort'],
  };
}

export function mapApiDatasetToModel(
  d: ApiDataset,
  projects: ApiProject[] = [],
): SpatialDataset {
  const parent = projects.find((p) => p.id === d.project_id);
  return {
    id: String(d.id),
    name: d.dataset_name,
    format: d.file_format,
    sizeBytes: d.file_size,
    sizeLabel: formatBytes(d.file_size),
    tissueType: d.tissue_type || parent?.tissue_type || 'Unspecified',
    organism: d.organism || parent?.organism || 'Homo sapiens',
    uploadedAt: d.created_at.slice(0, 10),
    status: d.processing_status,
    projectId: String(d.project_id),
    projectName: parent?.project_name ?? `Project #${d.project_id}`,
    spotsCount: 0,
    genesCount: 0,
    platform: 'Uploaded File',
    resolution: 'Registered',
    qcScore: d.processing_status === 'Processed' ? 95.0 : 0,
    summary: `Stored and verified (${d.file_format}, ${formatBytes(d.file_size)}).`,
  };
}

export const apiClient = {
  checkHealth: () =>
    request<{ status: string; app_name: string; api_version: string; database: string }>(
      '/health',
    ),

  register: (payload: { full_name: string; email: string; password: string }) =>
    request<AuthTokenPayload>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<AuthTokenPayload>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMe: () => request<ApiUser>('/users/me'),

  updateMe: (payload: { full_name: string }) =>
    request<ApiUser>('/users/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listProjects: () =>
    request<{ items: ApiProject[]; total: number; skip: number; limit: number }>(
      '/projects?limit=100',
    ),

  createProject: (payload: {
    project_name: string;
    description: string;
    research_objective: string;
    tissue_type: string;
    organism: string;
    research_context: string;
    status: ProjectStatus;
  }) =>
    request<ApiProject>('/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProject: (
    projectId: string | number,
    payload: Partial<{
      project_name: string;
      description: string;
      research_objective: string;
      tissue_type: string;
      organism: string;
      research_context: string;
      status: ProjectStatus;
    }>,
  ) =>
    request<ApiProject>(`/projects/${projectId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteProject: (projectId: string | number) =>
    request<{ deleted_id: number }>(`/projects/${projectId}`, {
      method: 'DELETE',
    }),

  listDatasets: () =>
    request<{ items: ApiDataset[]; total: number; skip: number; limit: number }>(
      '/datasets?limit=100',
    ),

  getDatasetPreview: (datasetId: string | number, maxRows = 20) =>
    request<ApiDatasetPreviewResponse>(
      `/datasets/${datasetId}/preview?max_rows=${maxRows}`,
    ),

  analyzeDataset: (datasetId: string | number) =>
    request<ApiDatasetAnalysisResponse>(`/datasets/${datasetId}/analyze`, {
      method: 'POST',
    }),

  deleteDataset: (datasetId: string | number) =>
    request<{ deleted_id: number }>(`/datasets/${datasetId}`, {
      method: 'DELETE',
    }),

  uploadDatasetWithProgress: (
    params: {
      file: File;
      projectId: string | number;
      tissueType?: string;
      organism?: string;
    },
    onProgress?: (percent: number) => void,
  ): Promise<UploadDatasetResponse> =>
    new Promise((resolve, reject) => {
      const token = getStoredToken();
      const formData = new FormData();
      formData.append('project_id', String(params.projectId));
      formData.append('tissue_type', params.tissueType ?? '');
      formData.append('organism', params.organism ?? '');
      formData.append('file', params.file);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE_URL}/datasets/upload`);
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        let parsed: ApiEnvelope<UploadDatasetResponse> & { error?: { code?: string } } | null = null;
        try {
          parsed = JSON.parse(xhr.responseText);
        } catch {
          parsed = null;
        }
        if (xhr.status >= 200 && xhr.status < 300 && parsed?.success) {
          onProgress?.(100);
          resolve(parsed.data);
          return;
        }
        reject(
          new ApiClientError(
            parsed?.message ?? `Upload failed (${xhr.status})`,
            xhr.status,
            parsed?.error?.code ?? 'UPLOAD_ERROR',
          ),
        );
      };

      xhr.onerror = () => {
        reject(
          new ApiClientError(
            'Unable to reach upload service. Check that the local service is running.',
            0,
            'NETWORK_ERROR',
          ),
        );
      };

      xhr.send(formData);
    }),

  searchLiterature: (payload: {
    query: string;
    max_results?: number;
    sources?: Array<'pubmed' | 'europepmc'>;
  }) =>
    request<ApiLiteratureSearchData>('/literature/search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listLiterature: (
    search?: string,
    limit = 50,
    options?: { source?: string; openAccessOnly?: boolean },
  ) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (search?.trim()) qs.set('search', search.trim());
    if (options?.source && options.source !== 'all') qs.set('source', options.source);
    if (options?.openAccessOnly) qs.set('open_access_only', 'true');
    return request<{
      items: ApiPublication[];
      total: number;
      skip: number;
      limit: number;
      open_access_count?: number;
    }>(`/literature?${qs.toString()}`);
  },

  runRagQuery: (payload: {
    project_id: number;
    research_question: string;
    tissue_type?: string;
    organism?: string;
    disease_context?: string;
    cell_types?: string[];
    maximum_publications?: number;
    fetch_external?: boolean;
  }) =>
    request<ApiRAGQueryData>('/rag/query', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runAgentsWorkflow: (payload: {
    project_id: number;
    research_question: string;
    dataset_id?: number | null;
    research_context?: Record<string, unknown>;
    max_publications?: number;
  }) =>
    request<ApiAgentRunExecutionData>('/agents/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listAgentRuns: (projectId?: number, limit = 25) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (projectId) qs.set('project_id', String(projectId));
    return request<ApiAgentRun[]>(`/agents/runs?${qs.toString()}`);
  },

  getAgentRunOutputs: (runId: number) =>
    request<ApiAgentOutput[]>(`/agents/runs/${runId}/outputs`),

  getAgentRunEvidence: (runId: number) =>
    request<ApiEvidenceRecord[]>(`/agents/runs/${runId}/evidence`),

  listResearchQueries: (projectId?: number, limit = 30) => {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (projectId) qs.set('project_id', String(projectId));
    return request<ApiResearchQueryRecord[]>(`/research/queries?${qs.toString()}`);
  },

  getResearchSummary: (queryId: number) =>
    request<ApiResearchSummaryData>(`/research/${queryId}/summary`),

  getResearchReferences: (queryId: number) =>
    request<ApiPublication[]>(`/research/${queryId}/references`),

  listReports: (projectId?: number, status?: string) => {
    const qs = new URLSearchParams();
    if (projectId) qs.set('project_id', String(projectId));
    if (status && status !== 'ALL') qs.set('report_status', status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<ApiResearchReport[]>(`/reports${suffix}`);
  },

  createReport: (payload: {
    project_id: number;
    report_title: string;
    report_status: 'Draft' | 'In Review' | 'Finalized';
    dataset_name?: string;
    author?: string;
    word_count?: number;
    citation_count?: number;
    sections: ApiReportSection[];
  }) =>
    request<ApiResearchReport>('/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  compileReport: (payload: {
    project_id: number;
    dataset_id?: number | null;
    agent_run_id?: number | null;
    query_id?: number | null;
    research_question?: string;
    report_title?: string;
    report_status?: 'Draft' | 'In Review' | 'Finalized';
  }) =>
    request<ApiResearchReport>('/reports/compile', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateReportStatus: (
    reportId: number | string,
    status: 'Draft' | 'In Review' | 'Finalized',
  ) =>
    request<ApiResearchReport>(`/reports/${reportId}`, {
      method: 'PUT',
      body: JSON.stringify({ report_status: status }),
    }),

  deleteReport: (reportId: number | string) =>
    request<{ id: number }>(`/reports/${reportId}`, {
      method: 'DELETE',
    }),
};
