export type ProjectStatus = 'Active' | 'Completed' | 'In Review' | 'Draft';
export type DatasetFormat = '.h5ad' | '.csv' | '.mtx' | '.tif' | '.tiff';
export type DatasetStatus = 'Processed' | 'Processing' | 'Queued' | 'Error';
export type AgentStatus = 'Completed' | 'Running' | 'Queued' | 'Idle';
export type ReportStatus = 'Finalized' | 'Draft' | 'In Review';

export interface ResearchProject {
  id: string;
  name: string;
  description: string;
  objective: string;
  tissueType: string;
  organism: string;
  diseaseContext: string;
  datasetCount: number;
  analysisCount: number;
  createdAt: string;
  updatedAt: string;
  status: ProjectStatus;
  leadInvestigator: string;
  tags: string[];
}

export interface DatasetPreview {
  availableOnDisk: boolean;
  headerVerified: boolean;
  summaryNote?: string;
  columns?: string[];
  rows?: string[][];
  totalRows?: number;
  totalRowsTruncated?: boolean;
  dimensions?: { rows: number; columns: number; entries?: number };
  imageInfo?: { width?: number; height?: number; bitsPerSample?: number; samplesPerPixel?: number };
  detectedCellTypes?: string[];
  spatialColumns?: string[];
  container?: string;
}

export interface DatasetGeneStat {
  symbol: string;
  meanValue: number;
  expressingPct: number;
  minVal: number;
  maxVal: number;
  distribution: number[];
}

export interface DatasetClusterStat {
  name: string;
  count: number;
  percentage: number;
  color: string;
}

export interface DatasetSpatialSeries {
  name: string;
  color: string;
  x: number[];
  y: number[];
  text: string[];
  expr?: Record<string, number[]>;
}

export interface DatasetAnalysisResult {
  processed: boolean;
  isTabular: boolean;
  analyzedRows: number;
  analyzedGenesCount: number;
  spatialCoordinatesFound: boolean;
  cellLabelColumn?: string | null;
  genes: DatasetGeneStat[];
  clusters: DatasetClusterStat[];
  heatmap?: {
    clusters: string[];
    genes: string[];
    zMatrix: number[][];
  };
  spatialPoints: DatasetSpatialSeries[];
  coOccurrence: Array<{
    pair: string;
    zScore: string;
    interaction: string;
  }>;
  summaryNote: string;
}

export interface SpatialDataset {
  id: string;
  name: string;
  format: DatasetFormat;
  sizeBytes: number;
  sizeLabel: string;
  tissueType: string;
  organism: string;
  uploadedAt: string;
  status: DatasetStatus;
  projectId: string;
  projectName: string;
  spotsCount: number;
  genesCount: number;
  platform: string;
  resolution: string;
  qcScore: number;
  summary: string;
  preview?: DatasetPreview;
  analysis?: DatasetAnalysisResult;
}

export interface ActivityEvent {
  id: string;
  type: 'analysis' | 'dataset' | 'project' | 'agent' | 'report';
  title: string;
  description: string;
  timestamp: string;
}

export interface AIAgent {
  id: string;
  order: number;
  name: string;
  shortName: string;
  description: string;
  status: AgentStatus;
  currentTask: string;
  lastExecution: string;
  durationSec: number;
  outputSummary: string;
  confidenceLabel: string;
  capabilities: string[];
}

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  agentName: string;
  level: 'INFO' | 'SUCCESS' | 'WARN';
  message: string;
}

export interface Publication {
  id: string;
  title: string;
  authors: string[];
  year: number;
  journal: string;
  abstract: string;
  doiLabel: string;
  sourceUrl: string;
  relevanceScore: number;
  evidenceTags: string[];
  keyFinding: string;
  citedByAgents: string[];
}

export interface ResearchQuestion {
  id: string;
  question: string;
  status: 'Answered' | 'Exploring';
  linkedCitations: number;
  summary: string;
}

export interface ResearchReportSection {
  id: string;
  number: number;
  title: string;
  content: string;
  highlights?: { label: string; value: string }[];
}

export interface ResearchReport {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  datasetName: string;
  generatedAt: string;
  status: ReportStatus;
  author: string;
  wordCount: number;
  citationCount: number;
  sections: ResearchReportSection[];
}

export interface GeneOption {
  symbol: string;
  name: string;
  meanLog2Cpm: number;
  expressingSpotsPct: number;
  moransI: number;
  adjPValue: string;
  expressionByRegion: number[];
}

export interface CellCluster {
  id: string;
  name: string;
  count: number;
  percentage: number;
  color: string;
  markers: string[];
  description: string;
}

export interface TissueRegion {
  id: string;
  name: string;
  areaMm2: number;
  spotCount: number;
  cellDensity: string;
  dominantCluster: string;
  meanUmiPerSpot: number;
  description: string;
  accentColor: string;
}

export interface UserNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
  type: 'success' | 'info' | 'warning';
}

export interface UserProfile {
  fullName: string;
  initials: string;
  email: string;
  role: string;
  department: string;
  institution: string;
  location: string;
  orcid: string;
  bio: string;
  researchInterests: string[];
  joinedDate: string;
}
