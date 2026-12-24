import type { GeneOption, CellCluster, TissueRegion } from '@/types';

export const regionLabels = [
  'Tumor Core',
  'Stroma',
  'TLS Niche',
  'Alveolar',
  'Endothelial',
  'Macrophage',
];

export const geneOptions: GeneOption[] = [
  {
    symbol: 'EPCAM',
    name: 'Epithelial Cell Adhesion Molecule',
    meanLog2Cpm: 4.82,
    expressingSpotsPct: 64.3,
    moransI: 0.74,
    adjPValue: '1.2e-18',
    expressionByRegion: [2.3, 0.2, -0.4, 0.5, -0.8, -0.6],
  },
  {
    symbol: 'COL1A1',
    name: 'Collagen Type I Alpha 1 Chain',
    meanLog2Cpm: 4.19,
    expressingSpotsPct: 51.8,
    moransI: 0.69,
    adjPValue: '4.6e-15',
    expressionByRegion: [-0.4, 2.4, -0.1, -0.7, 0.3, 0.1],
  },
  {
    symbol: 'CD3D',
    name: 'CD3 Delta Subunit of T-Cell Receptor',
    meanLog2Cpm: 3.12,
    expressingSpotsPct: 38.5,
    moransI: 0.62,
    adjPValue: '8.1e-13',
    expressionByRegion: [-0.2, 0.5, 2.1, -0.5, -0.3, 0.2],
  },
  {
    symbol: 'GZMB',
    name: 'Granzyme B Cytotoxic Marker',
    meanLog2Cpm: 2.68,
    expressingSpotsPct: 24.9,
    moransI: 0.58,
    adjPValue: '2.3e-11',
    expressionByRegion: [0.1, 0.4, 1.9, -0.8, -0.5, 0.3],
  },
  {
    symbol: 'CD68',
    name: 'Macrophage Scavenger Receptor',
    meanLog2Cpm: 3.45,
    expressingSpotsPct: 44.2,
    moransI: 0.61,
    adjPValue: '5.4e-12',
    expressionByRegion: [0.3, 0.7, 0.6, -0.2, -0.4, 2.2],
  },
  {
    symbol: 'MS4A1',
    name: 'Membrane Spanning 4-Domains A1 (CD20)',
    meanLog2Cpm: 2.14,
    expressingSpotsPct: 19.6,
    moransI: 0.71,
    adjPValue: '9.8e-16',
    expressionByRegion: [-0.6, -0.2, 2.5, -0.7, -0.6, 0.1],
  },
];

export const heatmapMatrix: number[][] = geneOptions.map((g) => g.expressionByRegion);

export const cellClusters: CellCluster[] = [
  {
    id: 'cl-epi',
    name: 'Epithelial Tumor',
    count: 18590,
    percentage: 38.0,
    color: '#0E1F2F',
    markers: ['EPCAM', 'KRT19', 'NKX2-1'],
    description: 'Dense malignant epithelial sheets localized within the central tumor core.',
  },
  {
    id: 'cl-caf',
    name: 'Cancer-Assoc. Fibroblasts',
    count: 11741,
    percentage: 24.0,
    color: '#3B6998',
    markers: ['COL1A1', 'ACTA2', 'FAP'],
    description: 'Desmoplastic stromal barrier encircling epithelial islands and vascular tracts.',
  },
  {
    id: 'cl-tcell',
    name: 'CD8+ Cytotoxic T Cells',
    count: 8806,
    percentage: 18.0,
    color: '#0D9488',
    markers: ['CD3D', 'CD8A', 'GZMB'],
    description: 'Effector lymphocytes concentrated along invasive margins and TLS borders.',
  },
  {
    id: 'cl-mac',
    name: 'Alveolar Macrophages',
    count: 5870,
    percentage: 12.0,
    color: '#5B9BD5',
    markers: ['CD68', 'MARCO', 'APOE'],
    description: 'Myeloid infiltrate dispersed across stromal corridors and normal parenchyma.',
  },
  {
    id: 'cl-bcell',
    name: 'B Cells / TLS',
    count: 3913,
    percentage: 8.0,
    color: '#80CBC4',
    markers: ['MS4A1', 'CD79A', 'CXCL13'],
    description: 'Tightly aggregated lymphoid follicles indicative of localized immune priming.',
  },
];

export const dashboardGeneSummary = [
  { gene: 'EPCAM', value: 8.84, color: '#0E1F2F' },
  { gene: 'COL1A1', value: 7.62, color: '#244A6E' },
  { gene: 'CD3D', value: 6.41, color: '#0D9488' },
  { gene: 'PTPRC', value: 5.8, color: '#3B6998' },
  { gene: 'MKI67', value: 4.19, color: '#6E99C2' },
  { gene: 'TP53', value: 3.52, color: '#99B7D6' },
];

export const coOccurrenceRows = [
  { pair: 'CD8+ T Cell ↔ B Cell (TLS)', zScore: '+14.2', interaction: 'Enriched' as const },
  { pair: 'Tumor ↔ Fibroblast', zScore: '+9.8', interaction: 'Enriched' as const },
  { pair: 'Tumor ↔ CD8+ T Cell', zScore: '-6.4', interaction: 'Depleted' as const },
  { pair: 'Macrophage ↔ Fibroblast', zScore: '+7.1', interaction: 'Enriched' as const },
  { pair: 'B Cell ↔ Alveolar Epithelium', zScore: '-4.2', interaction: 'Depleted' as const },
];

export const tissueRegions: TissueRegion[] = [
  {
    id: 'roi-core',
    name: 'Tumor Core',
    areaMm2: 4.28,
    spotCount: 18590,
    cellDensity: '4,343 / mm²',
    dominantCluster: 'Epithelial Tumor',
    meanUmiPerSpot: 12480,
    description: 'Malignant epithelial core with high EPCAM signal.',
    accentColor: '#0E1F2F',
  },
  {
    id: 'roi-border',
    name: 'Stromal Border',
    areaMm2: 3.12,
    spotCount: 12940,
    cellDensity: '4,147 / mm²',
    dominantCluster: 'Cancer-Assoc. Fibroblasts',
    meanUmiPerSpot: 9860,
    description: 'Fibrotic interface rich in COL1A1/ACTA2 fibroblasts.',
    accentColor: '#3B6998',
  },
  {
    id: 'roi-tls',
    name: 'Tertiary Lymphoid Structure',
    areaMm2: 1.46,
    spotCount: 6810,
    cellDensity: '4,664 / mm²',
    dominantCluster: 'B Cells / TLS',
    meanUmiPerSpot: 11240,
    description: 'Immune hub with MS4A1+ B cells and CD3D+ T cells.',
    accentColor: '#0D9488',
  },
];

// Deterministic pseudo-random helper so spatial preview points stay crisp & consistent
function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface SpatialPointCluster {
  name: string;
  color: string;
  x: number[];
  y: number[];
  text: string[];
}

export function generateSpatialPreviewPoints(): SpatialPointCluster[] {
  const rand = seededRandom(42);
  const specs = [
    { name: 'Epithelial Tumor', color: '#0E1F2F', cx: 34, cy: 52, spread: 14, count: 95 },
    { name: 'Cancer-Assoc. Fibroblasts', color: '#3B6998', cx: 52, cy: 48, spread: 16, count: 72 },
    { name: 'CD8+ Cytotoxic T Cells', color: '#0D9488', cx: 68, cy: 55, spread: 11, count: 58 },
    { name: 'Alveolar Macrophages', color: '#5B9BD5', cx: 46, cy: 26, spread: 13, count: 44 },
    { name: 'B Cells / TLS', color: '#26A69A', cx: 74, cy: 62, spread: 6.5, count: 38 },
  ];

  return specs.map((spec) => {
    const x: number[] = [];
    const y: number[] = [];
    const text: string[] = [];
    for (let i = 0; i < spec.count; i++) {
      const u1 = Math.max(0.0001, rand());
      const u2 = rand();
      const r = Math.sqrt(-2 * Math.log(u1)) * spec.spread * 0.52;
      const theta = 2 * Math.PI * u2;
      const px = Number(Math.min(96, Math.max(4, spec.cx + r * Math.cos(theta))).toFixed(1));
      const py = Number(Math.min(94, Math.max(6, spec.cy + r * Math.sin(theta))).toFixed(1));
      x.push(px);
      y.push(py);
      text.push(`${spec.name} · (${px}, ${py}) µm [Preview]`);
    }
    return { name: spec.name, color: spec.color, x, y, text };
  });
}

export function generateExpressionDistribution(geneSymbol: string): number[] {
  const gene = geneOptions.find((g) => g.symbol === geneSymbol) ?? geneOptions[0];
  const rand = seededRandom(gene.symbol.charCodeAt(0) * 137 + gene.symbol.charCodeAt(1) * 31);
  const values: number[] = [];
  for (let i = 0; i < 160; i++) {
    const base = gene.meanLog2Cpm + (rand() - 0.5) * 3.1;
    values.push(Number(Math.max(0.1, base).toFixed(2)));
  }
  return values;
}
