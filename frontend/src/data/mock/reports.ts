import type { ResearchReport } from '@/types';

export const initialReports: ResearchReport[] = [
  {
    id: 'rep-luad-01',
    title: 'LUAD Tumor Microenvironment — Spatial Niche Summary',
    projectId: 'proj-luad-01',
    projectName: 'LUAD Tumor Microenvironment',
    datasetName: 'Human_Lung_Visium_HD.h5ad',
    generatedAt: '2026-12-21',
    status: 'Finalized',
    author: 'Dr. Elena Rostova',
    wordCount: 3420,
    citationCount: 4,
    sections: [
      {
        id: 's1',
        number: 1,
        title: 'Research Objective',
        content:
          'This illustrative report preview outlines the spatial organization of epithelial tumor cores, desmoplastic stromal borders, and candidate tertiary lymphoid structures within a representative lung adenocarcinoma section.',
      },
      {
        id: 's2',
        number: 2,
        title: 'Dataset Description',
        content:
          'Preview metadata references Human_Lung_Visium_HD.h5ad containing 48,920 spatial capture spots and 18,412 profiled genes registered to a brightfield H&E reference image.',
        highlights: [
          { label: 'Total Spots', value: '48,920' },
          { label: 'Genes Profiled', value: '18,412' },
          { label: 'QC Score', value: '96.4%' },
          { label: 'Platform', value: 'Visium HD' },
        ],
      },
      {
        id: 's3',
        number: 3,
        title: 'Methodology',
        content:
          'Illustrative workflow summarizes morphology alignment, spot quality filtering, reference-guided cell population annotation, spatial autocorrelation evaluation, and neighborhood co-occurrence enrichment.',
      },
      {
        id: 's4',
        number: 4,
        title: 'Gene Expression Findings',
        content:
          'In the sample preview, EPCAM demonstrates strong concentration inside the Tumor Core (mean log2CPM 4.82; Moran’s I 0.74), while COL1A1 delineates surrounding stromal tracts and MS4A1 marks focal lymphoid aggregates.',
      },
      {
        id: 's5',
        number: 5,
        title: 'Cell Population Analysis',
        content:
          'Illustrative deconvolution allocates spots across Epithelial Tumor (38.0%), Cancer-Associated Fibroblasts (24.0%), CD8+ Cytotoxic T Cells (18.0%), Alveolar Macrophages (12.0%), and B Cells / TLS (8.0%).',
      },
      {
        id: 's6',
        number: 6,
        title: 'Spatial Neighborhood Analysis',
        content:
          'Sample co-occurrence scoring indicates enriched pairing between CD8+ T Cells and B Cells (+14.2 Z-score) alongside Tumor and Fibroblasts (+9.8 Z-score), while Tumor ↔ CD8+ T Cell shows relative depletion (-6.4 Z-score).',
      },
      {
        id: 's7',
        number: 7,
        title: 'Literature Evidence',
        content:
          'Four sample literature records are linked to illustrate how retrieved evidence snippets contextualize immune hub formation and fibroblast-mediated spatial exclusion.',
      },
      {
        id: 's8',
        number: 8,
        title: 'Evidence Validation',
        content:
          'All statements in this preview report are clearly flagged as illustrative sample content awaiting real dataset processing and live literature verification.',
      },
      {
        id: 's9',
        number: 9,
        title: 'Limitations',
        content:
          'No biological conclusions should be drawn from this preview workspace. Actual statistical testing, batch correction, and multi-sample replication are required for research findings.',
      },
      {
        id: 's10',
        number: 10,
        title: 'References',
        content:
          '[1] Henderson L. et al. (2025) — Sample Ref · TLS-2025-01. [2] Krishnan R. et al. (2024) — Sample Ref · CAF-2024-14. [3] Moreau A. et al. (2025) — Sample Ref · MET-2025-07. [4] Patel N. et al. (2023) — Sample Ref · MAC-2023-22.',
      },
    ],
  },
  {
    id: 'rep-cortex-02',
    title: 'Cortical Layering Atlas — Laminar Expression Preview',
    projectId: 'proj-cortex-02',
    projectName: 'Cortical Layering Atlas',
    datasetName: 'Mouse_Cortex_Sagittal_S1.h5ad',
    generatedAt: '2026-12-19',
    status: 'In Review',
    author: 'Dr. Elena Rostova',
    wordCount: 2810,
    citationCount: 3,
    sections: [
      {
        id: 'c1',
        number: 1,
        title: 'Research Objective',
        content:
          'Sample preview examining laminar gene expression boundaries and spatial gradient stability across adult mouse somatosensory cortex layers I–VI.',
      },
      {
        id: 'c2',
        number: 2,
        title: 'Dataset Description',
        content:
          'Representative mouse brain cortex dataset with 31,450 spatial spots and 16,240 genes aligned to sagittal tissue orientation.',
      },
      {
        id: 'c3',
        number: 3,
        title: 'Methodology',
        content:
          'Standard illustrative spatial profiling outline incorporating normalization, clustering, and cortical depth marker inspection.',
      },
      {
        id: 'c4',
        number: 4,
        title: 'Gene Expression Findings',
        content:
          'Preview markers exhibit expected laminar stratification across superficial, middle, and deep cortical layers.',
      },
      {
        id: 'c5',
        number: 5,
        title: 'Cell Population Analysis',
        content:
          'Excitatory neuron subtypes dominate mid-cortical zones with interspersed inhibitory interneurons and glial populations.',
      },
      {
        id: 'c6',
        number: 6,
        title: 'Spatial Neighborhood Analysis',
        content:
          'Nearest-neighbor consistency scores highlight sharp transitions at layer II/III and layer IV/V boundaries.',
      },
      {
        id: 'c7',
        number: 7,
        title: 'Literature Evidence',
        content:
          'Linked sample records provide context for reference atlas benchmarking and reproducibility checks.',
      },
      {
        id: 'c8',
        number: 8,
        title: 'Evidence Validation',
        content:
          'Preview status indicator confirms illustrative content pending full analytical execution.',
      },
      {
        id: 'c9',
        number: 9,
        title: 'Limitations',
        content:
          'Single-section preview cannot capture full anatomical variability across serial brain sections.',
      },
      {
        id: 'c10',
        number: 10,
        title: 'References',
        content: 'Illustrative placeholder citations attached for report structure preview.',
      },
    ],
  },
  {
    id: 'rep-tnbc-03',
    title: 'TNBC Immune Neighborhoods — Draft Evidence Brief',
    projectId: 'proj-tnbc-04',
    projectName: 'TNBC Immune Neighborhoods',
    datasetName: 'TNBC_Biopsy_09_Matrix.mtx',
    generatedAt: '2026-12-16',
    status: 'Draft',
    author: 'Dr. Priya Nair',
    wordCount: 1960,
    citationCount: 2,
    sections: [
      {
        id: 't1',
        number: 1,
        title: 'Research Objective',
        content:
          'Preliminary brief outlining cellular neighborhood comparison criteria across triple-negative breast cancer biopsy samples.',
      },
      {
        id: 't2',
        number: 2,
        title: 'Dataset Description',
        content: 'Sparse capture matrix covering 27,610 spots across a core needle biopsy specimen.',
      },
      {
        id: 't3',
        number: 3,
        title: 'Methodology',
        content: 'Draft analytical plan awaiting final cohort selection and parameter review.',
      },
      {
        id: 't4',
        number: 4,
        title: 'Gene Expression Findings',
        content: 'Placeholder summary ready to populate after live differential expression run.',
      },
      {
        id: 't5',
        number: 5,
        title: 'Cell Population Analysis',
        content: 'Lymphoid-rich aggregates highlighted for further spatial annotation.',
      },
      {
        id: 't6',
        number: 6,
        title: 'Spatial Neighborhood Analysis',
        content: 'Preliminary niche boundary sketch awaiting statistical permutation validation.',
      },
      {
        id: 't7',
        number: 7,
        title: 'Literature Evidence',
        content: 'Sample bibliography cards prepared for curator review.',
      },
      {
        id: 't8',
        number: 8,
        title: 'Evidence Validation',
        content: 'Pending downstream validation step.',
      },
      {
        id: 't9',
        number: 9,
        title: 'Limitations',
        content: 'Draft preview report for layout and structure review only.',
      },
      {
        id: 't10',
        number: 10,
        title: 'References',
        content: 'Sample references pending final verification.',
      },
    ],
  },
];
