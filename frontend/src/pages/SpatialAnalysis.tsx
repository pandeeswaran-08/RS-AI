import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { Data, Layout } from 'plotly.js';
import {
  Dna,
  PieChart,
  Network,
  Layers,
  Microscope,
  Download,
  Play,
  Loader2,
  CheckCircle2,
  Bot,
  Activity,
  RotateCcw,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { DataVisualizationCard } from '@/components/common/DataVisualizationCard';
import { PlotlyChart } from '@/components/common/PlotlyChart';
import { EmptyState } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterDropdown } from '@/components/common/FilterDropdown';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useWorkspace } from '@/context/WorkspaceContext';
import { apiClient, mapRawAnalysisToResult } from '@/services/api';
import { downloadCsv, downloadJson } from '@/utils/exporters';
import {
  geneOptions,
  regionLabels,
  heatmapMatrix,
  cellClusters,
  coOccurrenceRows,
  tissueRegions,
  generateSpatialPreviewPoints,
  generateExpressionDistribution,
} from '@/data/mock';
import { formatNumber, cn } from '@/lib/utils';
import type { DatasetAnalysisResult, DatasetSpatialSeries } from '@/types';

const STATIC_HISTOGRAM_CONFIG = { displayModeBar: false } as const;

export default function SpatialAnalysis() {
  const navigate = useNavigate();
  const { datasets, isLiveConnected, updateDatasetState, showToast } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();

  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(
    () => searchParams.get('datasetId') ?? '',
  );
  const [hasCleared, setHasCleared] = useState(false);
  const [selectedGene, setSelectedGene] = useState<string>(geneOptions[0].symbol);
  const [selectedRegionId, setSelectedRegionId] = useState<string>(tissueRegions[0].id);
  const [focusedCluster, setFocusedCluster] = useState<string | null>(null);
  const [colorBy, setColorBy] = useState<'cluster' | 'expression'>('cluster');
  const [processing, setProcessing] = useState(false);

  // Sync URL ?datasetId= and auto-select first available dataset unless explicitly cleared
  useEffect(() => {
    const paramId = searchParams.get('datasetId');
    if (paramId && datasets.some((d) => d.id === paramId)) {
      setSelectedDatasetId(paramId);
      setHasCleared(false);
      return;
    }
    if (!hasCleared && !selectedDatasetId && datasets.length > 0) {
      setSelectedDatasetId(datasets[0].id);
    }
  }, [searchParams, datasets, hasCleared, selectedDatasetId]);

  const activeDataset = useMemo(
    () => datasets.find((d) => d.id === selectedDatasetId) ?? null,
    [datasets, selectedDatasetId],
  );

  const runAnalysisForDataset = useCallback(
    async (datasetId: string, silent = false) => {
      if (!isLiveConnected || !/^\d+$/.test(datasetId)) {
        if (!silent) {
          const target = datasets.find((d) => d.id === datasetId);
          showToast(
            target?.analysis
              ? `Refreshed processed metrics for ${target.name}.`
              : `Refreshed preview workspace for ${target?.name ?? 'dataset'}.`,
          );
        }
        return;
      }

      setProcessing(true);
      try {
        const res = await apiClient.analyzeDataset(datasetId);
        const analysis = mapRawAnalysisToResult(res.analysis);
        updateDatasetState(datasetId, {
          analysis,
          status: analysis.processed ? 'Processed' : 'Queued',
          spotsCount: analysis.analyzedRows || undefined,
          genesCount: analysis.analyzedGenesCount || undefined,
          summary: analysis.summaryNote,
        });
        if (!silent) showToast(analysis.summaryNote);
      } catch (err) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : 'Unable to process dataset.');
        }
      } finally {
        setProcessing(false);
      }
    },
    [isLiveConnected, datasets, updateDatasetState, showToast],
  );

  // Automatically trigger processing for newly selected numeric live datasets
  useEffect(() => {
    if (!activeDataset) return;
    setFocusedCluster(null);
    setColorBy('cluster');
    if (
      isLiveConnected &&
      /^\d+$/.test(activeDataset.id) &&
      !activeDataset.analysis
    ) {
      void runAnalysisForDataset(activeDataset.id, true);
    }
  }, [activeDataset, isLiveConnected, runAnalysisForDataset]);

  const realAnalysis: DatasetAnalysisResult | null = activeDataset?.analysis ?? null;
  const usingRealData = Boolean(
    realAnalysis &&
      realAnalysis.processed &&
      (realAnalysis.genes.length > 0 || realAnalysis.clusters.length > 0),
  );

  const availableGenes = useMemo(() => {
    if (usingRealData && realAnalysis && realAnalysis.genes.length > 0) {
      return realAnalysis.genes.map((g) => g.symbol);
    }
    return geneOptions.map((g) => g.symbol);
  }, [usingRealData, realAnalysis]);

  useEffect(() => {
    if (availableGenes.length > 0 && !availableGenes.includes(selectedGene)) {
      setSelectedGene(availableGenes[0]);
    }
  }, [availableGenes, selectedGene]);

  const activeRealGene = useMemo(() => {
    if (!usingRealData || !realAnalysis) return null;
    return (
      realAnalysis.genes.find((g) => g.symbol === selectedGene) ??
      realAnalysis.genes[0] ??
      null
    );
  }, [usingRealData, realAnalysis, selectedGene]);

  const activeMockGene = useMemo(
    () => geneOptions.find((g) => g.symbol === selectedGene) ?? geneOptions[0],
    [selectedGene],
  );

  const activeRegion = useMemo(
    () => tissueRegions.find((r) => r.id === selectedRegionId) ?? tissueRegions[0],
    [selectedRegionId],
  );

  const displayedClusters = useMemo(() => {
    if (usingRealData && realAnalysis && realAnalysis.clusters.length > 0) {
      return realAnalysis.clusters.map((c, idx) => ({
        id: `real-cl-${idx}`,
        name: c.name,
        count: c.count,
        percentage: c.percentage,
        color: c.color,
        markers: availableGenes.slice(0, 3),
      }));
    }
    return cellClusters;
  }, [usingRealData, realAnalysis, availableGenes]);

  const totalSpotsDisplay = useMemo(() => {
    if (usingRealData && realAnalysis) {
      return realAnalysis.analyzedRows || displayedClusters.reduce((s, c) => s + c.count, 0);
    }
    return 48920;
  }, [usingRealData, realAnalysis, displayedClusters]);

  const activeCoOccurrence = useMemo(() => {
    if (usingRealData && realAnalysis) return realAnalysis.coOccurrence;
    return coOccurrenceRows;
  }, [usingRealData, realAnalysis]);

  const maxAbsProximityScore = useMemo(
    () =>
      Math.max(
        1,
        ...activeCoOccurrence.map((row) => Math.abs(parseFloat(String(row.zScore)) || 0)),
      ),
    [activeCoOccurrence],
  );

  const spatialSeries = useMemo<DatasetSpatialSeries[]>(() => {
    if (usingRealData && realAnalysis && realAnalysis.spatialPoints.length > 0) {
      return realAnalysis.spatialPoints;
    }
    return generateSpatialPreviewPoints();
  }, [usingRealData, realAnalysis]);

  const canColorByExpression = useMemo(
    () =>
      Boolean(
        usingRealData &&
          realAnalysis?.spatialCoordinatesFound &&
          spatialSeries.some((s) => (s.expr?.[selectedGene]?.length ?? 0) > 0),
      ),
    [usingRealData, realAnalysis, spatialSeries, selectedGene],
  );

  useEffect(() => {
    if (colorBy === 'expression' && !canColorByExpression) {
      setColorBy('cluster');
    }
  }, [colorBy, canColorByExpression]);

  // --- Memoized Plotly Trace & Layout Definitions ---
  const heatmapData = useMemo<Data[]>(() => {
    const xLabels =
      usingRealData && realAnalysis?.heatmap?.clusters.length
        ? realAnalysis.heatmap.clusters
        : regionLabels;
    const yLabels =
      usingRealData && realAnalysis?.heatmap?.genes.length
        ? realAnalysis.heatmap.genes
        : geneOptions.map((g) => g.symbol);
    const zVals =
      usingRealData && realAnalysis?.heatmap?.zMatrix.length
        ? realAnalysis.heatmap.zMatrix
        : heatmapMatrix;

    return [
      {
        type: 'heatmap',
        z: zVals,
        x: xLabels,
        y: yLabels,
        xgap: 3,
        ygap: 3,
        colorscale: [
          [0, '#F0F5F9'],
          [0.45, '#7BB2C7'],
          [0.78, '#0D9488'],
          [1, '#0E1F2F'],
        ],
        hovertemplate: '<b>%{y}</b> in %{x}<br>Z-score: %{z:.2f}<extra></extra>',
        colorbar: {
          thickness: 9,
          outlinewidth: 0,
          tickfont: { size: 9.5, color: '#64748B' },
        },
      },
    ];
  }, [usingRealData, realAnalysis]);

  const heatmapLayout = useMemo<Partial<Layout>>(
    () => ({
      margin: { t: 8, r: 42, b: 36, l: 74 },
      xaxis: { tickfont: { size: 10 } },
      yaxis: {
        tickfont: {
          size: 10.5,
          family: 'Plus Jakarta Sans, sans-serif',
          color: '#0E1F2F',
        },
      },
    }),
    [],
  );

  const histogramData = useMemo<Data[]>(() => {
    const values =
      activeRealGene && activeRealGene.distribution.length > 0
        ? activeRealGene.distribution
        : generateExpressionDistribution(selectedGene);
    return [
      {
        type: 'histogram',
        x: values,
        nbinsx: 20,
        marker: {
          color: 'rgba(13, 148, 136, 0.85)',
          line: { color: '#FFFFFF', width: 1.2 },
        },
        hovertemplate: 'Range: %{x:.2f}<br>Count: %{y}<extra></extra>',
      },
    ];
  }, [activeRealGene, selectedGene]);

  const histogramLayout = useMemo<Partial<Layout>>(
    () => ({
      margin: { t: 6, r: 12, b: 32, l: 40 },
      xaxis: {
        title: {
          text: usingRealData ? `${selectedGene} (observed value)` : 'log2(CPM + 1)',
          font: { size: 10, color: '#64748B' },
        },
        gridcolor: '#F1F5F9',
      },
      yaxis: { gridcolor: '#F1F5F9' },
    }),
    [usingRealData, selectedGene],
  );

  const donutData = useMemo<Data[]>(
    () => [
      {
        type: 'pie',
        hole: 0.64,
        values: displayedClusters.map((c) => c.count),
        labels: displayedClusters.map((c) => c.name),
        marker: {
          colors: displayedClusters.map((c) => c.color),
          line: { color: '#FFFFFF', width: 2.5 },
        },
        pull: displayedClusters.map((c) => (focusedCluster === c.name ? 0.05 : 0)),
        textinfo: 'none',
        hovertemplate: '<b>%{label}</b><br>%{value:,} spots (%{percent})<extra></extra>',
      },
    ],
    [displayedClusters, focusedCluster],
  );

  const donutLayout = useMemo<Partial<Layout>>(
    () => ({
      margin: { t: 6, r: 6, b: 6, l: 6 },
      showlegend: false,
      annotations: [
        {
          text: `<b>${formatNumber(totalSpotsDisplay)}</b><br><span style="font-size:9px;color:#64748B">SPOTS</span>`,
          showarrow: false,
          font: {
            family: 'Plus Jakarta Sans, sans-serif',
            size: 13,
            color: '#0E1F2F',
          },
        },
      ],
    }),
    [totalSpotsDisplay],
  );

  const scatterData = useMemo<Data[]>(() => {
    if (colorBy === 'expression' && canColorByExpression) {
      const allX: number[] = [];
      const allY: number[] = [];
      const allExpr: number[] = [];
      const allText: string[] = [];
      for (const series of spatialSeries) {
        if (focusedCluster && series.name !== focusedCluster) continue;
        const exprVals = series.expr?.[selectedGene] ?? [];
        for (let i = 0; i < series.x.length; i++) {
          allX.push(series.x[i]);
          allY.push(series.y[i]);
          const val = exprVals[i] ?? 0;
          allExpr.push(val);
          allText.push(`${series.text[i]}<br>${selectedGene}: ${val}`);
        }
      }
      return [
        {
          type: 'scatter',
          mode: 'markers',
          name: selectedGene,
          x: allX,
          y: allY,
          text: allText,
          hoverinfo: 'text',
          marker: {
            size: 7.5,
            color: allExpr,
            colorscale: [
              [0, '#E2E8F0'],
              [0.45, '#5EEAD4'],
              [0.75, '#0D9488'],
              [1, '#0E1F2F'],
            ],
            colorbar: {
              thickness: 9,
              outlinewidth: 0,
              title: { text: selectedGene, font: { size: 9.5, color: '#64748B' } },
              tickfont: { size: 9, color: '#64748B' },
            },
            opacity: 0.9,
            line: { color: '#FFFFFF', width: 0.4 },
          },
        },
      ];
    }

    return spatialSeries.map((cl) => {
      const dimmed = focusedCluster !== null && focusedCluster !== cl.name;
      return {
        type: 'scatter',
        mode: 'markers',
        name: cl.name,
        x: cl.x,
        y: cl.y,
        text: cl.text,
        hoverinfo: 'text',
        marker: {
          size: focusedCluster === cl.name ? 9 : 7.5,
          color: cl.color,
          opacity: dimmed ? 0.16 : 0.9,
          line: { color: '#FFFFFF', width: 0.6 },
        },
      };
    });
  }, [colorBy, canColorByExpression, spatialSeries, focusedCluster, selectedGene]);

  const scatterLayout = useMemo<Partial<Layout>>(() => {
    const isRealCoords = Boolean(usingRealData && realAnalysis?.spatialCoordinatesFound);
    return {
      margin: { t: 10, r: 12, b: 38, l: 44 },
      xaxis: {
        range: isRealCoords ? undefined : [0, 100],
        gridcolor: '#E6ECF2',
        zeroline: false,
        title: {
          text: isRealCoords ? 'Spatial X Coordinate' : 'X Coordinate (µm, scaled)',
          font: { size: 10, color: '#64748B' },
        },
      },
      yaxis: {
        range: isRealCoords ? undefined : [0, 100],
        gridcolor: '#E6ECF2',
        zeroline: false,
        title: {
          text: isRealCoords ? 'Spatial Y Coordinate' : 'Y Coordinate (µm, scaled)',
          font: { size: 10, color: '#64748B' },
        },
      },
      legend: {
        orientation: 'h',
        y: -0.24,
        x: 0.5,
        xanchor: 'center',
        font: { size: 10 },
      },
    };
  }, [usingRealData, realAnalysis]);

  // Real spatial domain metrics when real tabular coordinates exist
  const activeRealRegionStats = useMemo(() => {
    if (!usingRealData || displayedClusters.length === 0) return null;
    const targetName =
      focusedCluster && displayedClusters.some((c) => c.name === focusedCluster)
        ? focusedCluster
        : displayedClusters[0].name;
    const clusterObj = displayedClusters.find((c) => c.name === targetName) ?? displayedClusters[0];
    const pts = spatialSeries.find((s) => s.name === clusterObj.name);
    const xSpan =
      pts && pts.x.length > 0
        ? `${Math.min(...pts.x).toFixed(0)}–${Math.max(...pts.x).toFixed(0)}`
        : '—';
    const ySpan =
      pts && pts.y.length > 0
        ? `${Math.min(...pts.y).toFixed(0)}–${Math.max(...pts.y).toFixed(0)}`
        : '—';
    return {
      name: clusterObj.name,
      spotCount: clusterObj.count,
      sharePct: `${clusterObj.percentage.toFixed(1)}%`,
      xSpan,
      ySpan,
      topFeature: activeRealGene?.symbol ?? availableGenes[0] ?? '—',
    };
  }, [usingRealData, displayedClusters, focusedCluster, spatialSeries, activeRealGene, availableGenes]);

  const handleExportCsv = () => {
    if (!activeDataset) return;
    const base = activeDataset.name.replace(/\.[^.]+$/, '');
    if (usingRealData && realAnalysis) {
      const headers = ['Section', 'Name / Label', 'Primary Metric', 'Secondary Metric', 'Tertiary Metric'];
      const rows: Array<Array<string | number>> = [
        ...realAnalysis.genes.map((g) => [
          'Gene Expression',
          g.symbol,
          `Mean: ${g.meanValue}`,
          `Expressing %: ${g.expressingPct}%`,
          `Range: ${g.minVal}..${g.maxVal}`,
        ]),
        ...realAnalysis.clusters.map((c) => [
          'Cell Cluster',
          c.name,
          `Count: ${c.count}`,
          `Share: ${c.percentage}%`,
          '',
        ]),
        ...realAnalysis.coOccurrence.map((co) => [
          'Neighborhood',
          co.pair,
          `Z-Score: ${co.zScore}`,
          co.interaction,
          '',
        ]),
      ];
      downloadCsv(`${base}_analysis.csv`, headers, rows);
      showToast(`Exported processed analysis CSV for ${activeDataset.name}.`);
      return;
    }

    downloadCsv(
      `${base}_preview_analysis.csv`,
      ['Section', 'Item', 'Metric 1', 'Metric 2'],
      [
        ...geneOptions.map((g) => [
          'Gene',
          g.symbol,
          `log2CPM: ${g.meanLog2Cpm}`,
          `Spots %: ${g.expressingSpotsPct}%`,
        ]),
        ...cellClusters.map((c) => [
          'Cluster',
          c.name,
          `Count: ${c.count}`,
          `Share: ${c.percentage}%`,
        ]),
      ],
    );
    showToast(`Exported analysis table CSV for ${activeDataset.name}.`);
  };

  const handleExportJson = () => {
    if (!activeDataset) return;
    const base = activeDataset.name.replace(/\.[^.]+$/, '');
    downloadJson(`${base}_analysis.json`, {
      dataset: activeDataset.name,
      mode: usingRealData ? 'processed' : 'preview',
      analysis: realAnalysis ?? {
        genes: geneOptions,
        clusters: cellClusters,
        coOccurrence: coOccurrenceRows,
      },
    });
    showToast(`Exported JSON results for ${activeDataset.name}.`);
  };

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        title="Spatial Analysis"
        description="Gene expression, cell populations, spatial neighborhoods, and tissue regions."
        badge={usingRealData ? 'Processed Dataset' : 'Preview Data'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!activeDataset}
              onClick={handleExportCsv}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!activeDataset}
              onClick={handleExportJson}
            >
              JSON
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate('/agents')}
            >
              <Bot className="h-3.5 w-3.5 text-[#0D9488]" />
              Ask Agents
            </Button>
            <Button
              variant="accent"
              size="sm"
              disabled={!activeDataset || processing}
              onClick={() => activeDataset && void runAnalysisForDataset(activeDataset.id, false)}
            >
              {processing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {processing ? 'Processing...' : 'Process Data'}
            </Button>
          </div>
        }
      />

      {/* Dataset Selector & Context Bar */}
      <Card className="p-3.5 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <FilterDropdown
            label="Active Dataset"
            value={activeDataset?.id ?? ''}
            onChange={(val) => {
              setSelectedDatasetId(val);
              setHasCleared(val === '');
              if (val) {
                setSearchParams({ datasetId: val }, { replace: true });
              } else {
                setSearchParams({}, { replace: true });
              }
            }}
            options={[
              { label: '— Select a dataset —', value: '' },
              ...datasets.map((d) => ({ label: d.name, value: d.id })),
            ]}
          />
          {activeDataset && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="navy" className="italic">
                {activeDataset.organism}
              </Badge>
              <Badge variant="blue">{activeDataset.tissueType}</Badge>
              {usingRealData && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[10.5px] font-medium text-[#047857] ring-1 ring-inset ring-[#A7F3D0]">
                  <CheckCircle2 className="h-3 w-3" />
                  Live Processed
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 self-start lg:self-auto">
          {focusedCluster && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setFocusedCluster(null)}
              className="text-xs h-8"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Focus ({focusedCluster})
            </Button>
          )}
          {activeDataset && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setHasCleared(true);
                setSelectedDatasetId('');
                setSearchParams({}, { replace: true });
              }}
              className="text-xs h-8"
            >
              Clear selection
            </Button>
          )}
        </div>
      </Card>

      {!activeDataset ? (
        <EmptyState
          icon={Microscope}
          title="No dataset selected"
          description="Choose a spatial transcriptomics dataset from the selector above or upload one on the Datasets page to explore processed expression, cell populations, and spatial coordinates."
          action={
            datasets[0] ? (
              <Button
                variant="accent"
                size="sm"
                onClick={() => {
                  setHasCleared(false);
                  setSelectedDatasetId(datasets[0].id);
                }}
              >
                Load Dataset ({datasets[0].name})
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Compact KPI Strip */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
            <div className="animate-insight-in" style={{ animationDelay: '0ms' }}>
              <StatCard
                label="Analyzed spots"
                value={formatNumber(totalSpotsDisplay)}
                icon={Microscope}
                meta={usingRealData ? 'From uploaded file' : 'Sample spot grid'}
              />
            </div>
            <div className="animate-insight-in" style={{ animationDelay: '60ms' }}>
              <StatCard
                label="Assayed features"
                value={availableGenes.length}
                icon={Dna}
                meta={`Active: ${selectedGene}`}
              />
            </div>
            <div className="animate-insight-in" style={{ animationDelay: '120ms' }}>
              <StatCard
                label="Cell populations"
                value={displayedClusters.length}
                icon={PieChart}
                meta={focusedCluster ? `Focused: ${focusedCluster}` : 'Click a cluster to focus'}
              />
            </div>
            <div className="animate-insight-in" style={{ animationDelay: '180ms' }}>
              <StatCard
                label="Neighborhood pairs"
                value={activeCoOccurrence.length}
                icon={Activity}
                meta={
                  usingRealData && realAnalysis?.spatialCoordinatesFound
                    ? 'Spatial coordinates mapped'
                    : 'Co-occurrence summary'
                }
              />
            </div>
          </div>

          {/* Balanced Visualization Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* Section 1: Gene Expression (7 cols) */}
            <DataVisualizationCard
              className="xl:col-span-7"
              title="Gene Expression"
              subtitle={
                usingRealData
                  ? 'Computed expression heatmap & distribution from uploaded data'
                  : 'Illustrative cluster expression heatmap & distribution'
              }
              icon={<Dna className="h-4 w-4 text-[#0D9488]" />}
              actions={
                <FilterDropdown
                  label="Feature"
                  value={selectedGene}
                  onChange={setSelectedGene}
                  options={availableGenes.map((sym) => ({ label: sym, value: sym }))}
                />
              }
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
                {(activeRealGene
                  ? [
                      { label: 'Mean Value', value: activeRealGene.meanValue.toFixed(2) },
                      { label: 'Expressing', value: `${activeRealGene.expressingPct}%` },
                      { label: 'Min Value', value: activeRealGene.minVal.toFixed(2) },
                      { label: 'Max Value', value: activeRealGene.maxVal.toFixed(2) },
                    ]
                  : [
                      { label: 'Mean log2CPM', value: activeMockGene.meanLog2Cpm.toFixed(2) },
                      { label: 'Expressing', value: `${activeMockGene.expressingSpotsPct}%` },
                      { label: 'Moran’s I', value: activeMockGene.moransI.toFixed(2) },
                      { label: 'Adj. P-Value', value: activeMockGene.adjPValue },
                    ]
                ).map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-[#E6ECF2] bg-[#F6F8FB] px-3 py-2.5 transition-colors hover:border-[#BFE0E4] hover:bg-[#EDF6F7]/50"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[#64748B]">
                      {m.label}
                    </p>
                    <p className="mt-1 text-[15px] font-bold text-[#0E1F2F] tabular-nums">
                      {m.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-3.5">
                <div>
                  <p className="text-xs font-medium text-[#334155] mb-1">
                    Cluster Expression Heatmap (Z-Score{usingRealData ? '' : ' · Preview'})
                  </p>
                  <div className="h-[210px]">
                    <PlotlyChart data={heatmapData} layout={heatmapLayout} />
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-[#334155] mb-1">
                    {selectedGene} Expression Distribution
                  </p>
                  <div className="h-[145px]">
                    <PlotlyChart
                      data={histogramData}
                      layout={histogramLayout}
                      config={STATIC_HISTOGRAM_CONFIG}
                    />
                  </div>
                </div>
              </div>
            </DataVisualizationCard>

            {/* Section 2: Cell Population (5 cols, balanced height) */}
            <DataVisualizationCard
              className="xl:col-span-5"
              title="Cell Population"
              subtitle={
                usingRealData
                  ? 'Click a group to highlight on spatial tissue map'
                  : 'Cluster proportions & canonical marker genes'
              }
              icon={<PieChart className="h-4 w-4 text-[#0E1F2F]" />}
              actions={<Badge variant="mono">{displayedClusters.length} Groups</Badge>}
            >
              <div className="h-[185px]">
                <PlotlyChart
                  data={donutData}
                  layout={donutLayout}
                  config={STATIC_HISTOGRAM_CONFIG}
                />
              </div>

              <div className="mt-3 space-y-2 max-h-[265px] overflow-y-auto pr-1">
                {displayedClusters.map((c) => {
                  const isFocused = focusedCluster === c.name;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setFocusedCluster((prev) => (prev === c.name ? null : c.name))
                      }
                      className={cn(
                        'w-full text-left rounded-lg border px-3 py-2 transition-all cursor-pointer',
                        isFocused
                          ? 'border-[#0D9488] bg-[#EDF6F7]/70 ring-1 ring-[#BFE0E4]'
                          : 'border-[#E6ECF2] bg-[#F6F8FB]/60 hover:border-[#CBD5E1]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 font-medium text-[#0E1F2F] min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-[2px] shrink-0 transition-transform group-hover:scale-110"
                            style={{ backgroundColor: c.color }}
                          />
                          <span className="truncate">{c.name}</span>
                        </span>
                        <span className="text-[#0E1F2F] font-medium tabular-nums shrink-0">
                          {c.percentage.toFixed(1)}% ({formatNumber(c.count)})
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#E2E8F0]/80 overflow-hidden">
                        <div
                          className="h-full rounded-full animate-bar-grow"
                          style={{
                            width: `${Math.max(2, Math.min(100, c.percentage))}%`,
                            backgroundColor: c.color,
                          }}
                        />
                      </div>
                      {c.markers.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          {c.markers.map((marker) => (
                            <Badge
                              key={marker}
                              variant="mono"
                              className={cn(
                                'text-[10px] py-0 px-1.5',
                                marker === selectedGene &&
                                  'border-[#0D9488] bg-[#F0FDFA] text-[#0F766E]',
                              )}
                            >
                              {marker}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </DataVisualizationCard>

            {/* Section 3: Spatial Neighborhood (7 cols) */}
            <DataVisualizationCard
              className="xl:col-span-7"
              title="Spatial Neighborhood"
              subtitle={
                usingRealData && realAnalysis?.spatialCoordinatesFound
                  ? 'Tissue coordinates & expression overlay from uploaded file'
                  : 'Illustrative tissue coordinate scatter & co-occurrence'
              }
              icon={<Network className="h-4 w-4 text-[#0D9488]" />}
              actions={
                canColorByExpression ? (
                  <div className="inline-flex rounded-lg border border-[#E6ECF2] bg-[#F6F8FB] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setColorBy('cluster')}
                      className={cn(
                        'rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer',
                        colorBy === 'cluster'
                          ? 'bg-white text-[#0E1F2F] shadow-xs'
                          : 'text-[#64748B] hover:text-[#0E1F2F]',
                      )}
                    >
                      Clusters
                    </button>
                    <button
                      type="button"
                      onClick={() => setColorBy('expression')}
                      className={cn(
                        'rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer',
                        colorBy === 'expression'
                          ? 'bg-[#0D9488] text-white shadow-xs'
                          : 'text-[#64748B] hover:text-[#0E1F2F]',
                      )}
                    >
                      {selectedGene}
                    </button>
                  </div>
                ) : (
                  <Badge variant="mono">
                    {usingRealData && realAnalysis?.spatialCoordinatesFound
                      ? 'Observed Coordinates'
                      : 'Scale: 500 µm'}
                  </Badge>
                )
              }
            >
              <div className="h-[285px] rounded-lg border border-[#E6ECF2] bg-[#F6F8FB]/60 p-1">
                <PlotlyChart data={scatterData} layout={scatterLayout} />
              </div>

              <div className="mt-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B] mb-2">
                  Neighborhood Proximity Overview
                </p>
                {activeCoOccurrence.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-[#E6ECF2]">
                    <table className="w-full text-left border-collapse text-xs min-w-[440px]">
                      <thead>
                        <tr className="bg-[#F6F8FB] border-b border-[#E6ECF2] text-[10.5px] font-semibold uppercase tracking-wide text-[#64748B]">
                          <th className="py-2 px-3">Cell Pair</th>
                          <th className="py-2 px-3 text-right">Proximity Score</th>
                          <th className="py-2 px-3 text-right">Interaction</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6ECF2]">
                        {activeCoOccurrence.map((row) => {
                          const scoreMag = Math.abs(parseFloat(String(row.zScore)) || 0);
                          const barPct = Math.max(
                            6,
                            Math.min(100, (scoreMag / maxAbsProximityScore) * 100),
                          );
                          return (
                            <tr
                              key={row.pair}
                              className="hover:bg-[#EDF6F7]/40 transition-colors"
                            >
                              <td className="py-2 px-3 font-medium text-[#0E1F2F]">
                                {row.pair}
                              </td>
                              <td className="py-2 px-3 text-right text-[#334155] tabular-nums">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <span className="hidden sm:inline-block h-1.5 w-14 rounded-full bg-[#E2E8F0] overflow-hidden">
                                    <span
                                      className="block h-full rounded-full bg-[#0D9488] animate-bar-grow"
                                      style={{ width: `${barPct}%` }}
                                    />
                                  </span>
                                  <span>{row.zScore}</span>
                                </div>
                              </td>
                              <td className="py-2 px-3 text-right">
                                <StatusBadge status={row.interaction} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Dataset contains a single spatial group or non-coordinate entries; upload a multi-cluster coordinate CSV to compute pairwise proximity.
                  </p>
                )}
              </div>
            </DataVisualizationCard>

            {/* Section 4: Tissue Regions (5 cols) */}
            <DataVisualizationCard
              className="xl:col-span-5"
              title="Tissue Regions"
              subtitle={
                usingRealData
                  ? 'Active domain metrics & spatial extent summary'
                  : 'Histological ROI selector & metadata'
              }
              icon={<Layers className="h-4 w-4 text-[#3B6998]" />}
            >
              {activeRealRegionStats ? (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap gap-1.5">
                    {displayedClusters.slice(0, 6).map((cl) => {
                      const active = cl.name === activeRealRegionStats.name;
                      return (
                        <button
                          key={cl.id}
                          type="button"
                          onClick={() => setFocusedCluster(cl.name)}
                          className={cn(
                            'rounded-md border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer',
                            active
                              ? 'border-[#0E1F2F] bg-[#0E1F2F] text-white'
                              : 'border-[#E6ECF2] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0E1F2F]',
                          )}
                        >
                          {cl.name}
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-xs leading-relaxed text-[#475569]">
                    Inspecting spatial extent and proportion of{' '}
                    <strong className="text-[#0E1F2F]">{activeRealRegionStats.name}</strong> from{' '}
                    <span className="font-medium">{activeDataset.name}</span>.
                  </p>

                  <dl className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg border border-[#E6ECF2] bg-[#F6F8FB] p-3">
                      <dt className="text-[10.5px] text-[#64748B]">Spot Count</dt>
                      <dd className="mt-0.5 font-semibold text-[#0E1F2F] tabular-nums">
                        {formatNumber(activeRealRegionStats.spotCount)}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-[#E6ECF2] bg-[#F6F8FB] p-3">
                      <dt className="text-[10.5px] text-[#64748B]">Tissue Share</dt>
                      <dd className="mt-0.5 font-semibold text-[#0E1F2F] tabular-nums">
                        {activeRealRegionStats.sharePct}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-[#E6ECF2] bg-[#F6F8FB] p-3">
                      <dt className="text-[10.5px] text-[#64748B]">X Range</dt>
                      <dd className="mt-0.5 font-semibold text-[#0E1F2F] tabular-nums">
                        {activeRealRegionStats.xSpan}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-[#E6ECF2] bg-[#F6F8FB] p-3">
                      <dt className="text-[10.5px] text-[#64748B]">Y Range</dt>
                      <dd className="mt-0.5 font-semibold text-[#0E1F2F] tabular-nums">
                        {activeRealRegionStats.ySpan}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex items-center justify-between rounded-lg border border-[#E6ECF2] px-3 py-2 text-xs">
                    <span className="text-[#64748B]">Selected Feature</span>
                    <span className="font-semibold text-[#0D9488]">
                      {activeRealRegionStats.topFeature}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {tissueRegions.map((roi) => {
                      const active = roi.id === activeRegion.id;
                      return (
                        <button
                          key={roi.id}
                          type="button"
                          onClick={() => setSelectedRegionId(roi.id)}
                          className={cn(
                            'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer',
                            active
                              ? 'border-[#0E1F2F] bg-[#0E1F2F] text-white'
                              : 'border-[#E6ECF2] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0E1F2F]',
                          )}
                        >
                          {roi.name}
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative overflow-hidden rounded-lg border border-[#E6ECF2] bg-[#F5F2F8] aspect-[4/3] mb-4">
                    <svg
                      viewBox="0 0 400 300"
                      className="w-full h-full"
                      aria-label="Illustrative tissue region diagram"
                    >
                      <defs>
                        <pattern id="gridDots" width="16" height="16" patternUnits="userSpaceOnUse">
                          <circle cx="2" cy="2" r="0.8" fill="#CBD5E1" />
                        </pattern>
                      </defs>
                      <rect width="400" height="300" fill="#F8F5FA" />
                      <rect width="400" height="300" fill="url(#gridDots)" opacity="0.7" />
                      <path
                        d="M40,140 C40,70 110,40 175,65 C220,82 230,155 190,210 C150,260 65,245 45,195 Z"
                        fill="#0E1F2F"
                        fillOpacity={activeRegion.id === 'roi-core' ? 0.24 : 0.1}
                        stroke="#0E1F2F"
                        strokeWidth={activeRegion.id === 'roi-core' ? 2.5 : 1}
                        strokeDasharray={activeRegion.id === 'roi-core' ? '' : '4 3'}
                      />
                      <path
                        d="M175,65 C235,50 295,88 300,155 C304,215 245,255 190,210 C225,155 215,90 175,65 Z"
                        fill="#3B6998"
                        fillOpacity={activeRegion.id === 'roi-border' ? 0.28 : 0.1}
                        stroke="#3B6998"
                        strokeWidth={activeRegion.id === 'roi-border' ? 2.5 : 1}
                        strokeDasharray={activeRegion.id === 'roi-border' ? '' : '4 3'}
                      />
                      <circle
                        cx="308"
                        cy="168"
                        r="48"
                        fill="#0D9488"
                        fillOpacity={activeRegion.id === 'roi-tls' ? 0.3 : 0.12}
                        stroke="#0D9488"
                        strokeWidth={activeRegion.id === 'roi-tls' ? 2.5 : 1}
                        strokeDasharray={activeRegion.id === 'roi-tls' ? '' : '4 3'}
                      />
                      <text
                        x="115"
                        y="148"
                        textAnchor="middle"
                        fill="#0E1F2F"
                        fontSize="11"
                        fontWeight="600"
                      >
                        Tumor Core
                      </text>
                      <text
                        x="242"
                        y="148"
                        textAnchor="middle"
                        fill="#264D73"
                        fontSize="11"
                        fontWeight="600"
                      >
                        Stromal Border
                      </text>
                      <text
                        x="308"
                        y="172"
                        textAnchor="middle"
                        fill="#0F766E"
                        fontSize="10.5"
                        fontWeight="600"
                      >
                        TLS
                      </text>
                    </svg>
                    <div className="absolute bottom-2.5 left-2.5 rounded bg-white/95 border border-[#E6ECF2] px-2.5 py-1 text-[10.5px] font-medium text-[#0E1F2F] shadow-xs">
                      ROI: {activeRegion.name} · Schematic Preview
                    </div>
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs leading-relaxed text-[#475569]">
                      {activeRegion.description}
                    </p>
                    <dl className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-md border border-[#E6ECF2] bg-[#F6F8FB] p-2.5">
                        <dt className="text-[10.5px] text-[#64748B]">Area</dt>
                        <dd className="mt-0.5 font-semibold text-[#0E1F2F] tabular-nums">
                          {activeRegion.areaMm2.toFixed(2)} mm²
                        </dd>
                      </div>
                      <div className="rounded-md border border-[#E6ECF2] bg-[#F6F8FB] p-2.5">
                        <dt className="text-[10.5px] text-[#64748B]">Spot Count</dt>
                        <dd className="mt-0.5 font-semibold text-[#0E1F2F] tabular-nums">
                          {formatNumber(activeRegion.spotCount)}
                        </dd>
                      </div>
                      <div className="rounded-md border border-[#E6ECF2] bg-[#F6F8FB] p-2.5">
                        <dt className="text-[10.5px] text-[#64748B]">Cell Density</dt>
                        <dd className="mt-0.5 font-semibold text-[#0E1F2F] tabular-nums">
                          {activeRegion.cellDensity}
                        </dd>
                      </div>
                      <div className="rounded-md border border-[#E6ECF2] bg-[#F6F8FB] p-2.5">
                        <dt className="text-[10.5px] text-[#64748B]">Mean UMI / Spot</dt>
                        <dd className="mt-0.5 font-semibold text-[#0E1F2F] tabular-nums">
                          {formatNumber(activeRegion.meanUmiPerSpot)}
                        </dd>
                      </div>
                    </dl>
                    <div className="flex items-center justify-between rounded-md border border-[#E6ECF2] px-3 py-2 text-xs">
                      <span className="text-[#64748B]">Dominant Cluster</span>
                      <span className="font-semibold text-[#0E1F2F]">
                        {displayedClusters[0]?.name ?? activeRegion.dominantCluster}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </DataVisualizationCard>
          </div>
        </>
      )}
    </div>
  );
}
