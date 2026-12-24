import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FlaskConical,
  Database,
  Microscope,
  Bot,
  Plus,
  ArrowRight,
  Activity,
  Upload,
  BookOpen,
} from 'lucide-react';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PlotlyChart } from '@/components/common/PlotlyChart';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/context/WorkspaceContext';
import { cellClusters } from '@/data/mock';
import { formatDate, formatNumber, cn } from '@/lib/utils';

const regionTrendX = ['Region 1', 'Region 2', 'Region 3', 'Region 4', 'Region 5', 'Region 6'];
const regionTrendY = [1.8, 2.7, 2.2, 3.5, 3.1, 4.3];

export default function Dashboard() {
  const { projects, datasets, activities, agents, profile, isLiveConnected } = useWorkspace();

  const [hoveredClusterId, setHoveredClusterId] = useState<string | null>(null);

  const processedDatasets = datasets.filter((d) => d.status === 'Processed').length;
  const projectAnalysisCount = projects.reduce((sum, p) => sum + p.analysisCount, 0);
  const completedAnalyses = isLiveConnected
    ? processedDatasets + projectAnalysisCount
    : projectAnalysisCount;

  const totalSpots = cellClusters.reduce((sum, c) => sum + c.count, 0);
  const runningAgents = agents.filter((a) => a.status === 'Running').length;
  const activeProjects = projects.filter((p) => p.status === 'Active').length;
  const firstName = profile.fullName.replace(/^Dr\.\s*/i, '').split(' ')[0] || 'Researcher';

  const getActivityStyle = (type: string) => {
    if (type === 'dataset')
      return { Icon: Database, cls: 'bg-[#EBF2F8] text-[#264D73] ring-1 ring-[#D4E3F0]' };
    if (type === 'analysis')
      return { Icon: Activity, cls: 'bg-[#EDF6F7] text-[#0D9488] ring-1 ring-[#C7E3E6]' };
    if (type === 'agent')
      return { Icon: Bot, cls: 'bg-[#EEF2F6] text-[#0E1F2F] ring-1 ring-[#D8E1EB]' };
    if (type === 'report')
      return { Icon: FlaskConical, cls: 'bg-[#FFFBEB] text-[#B45309] ring-1 ring-[#FDE68A]/70' };
    return { Icon: FlaskConical, cls: 'bg-[#ECFDF5] text-[#059669] ring-1 ring-[#BBF7D0]/80' };
  };

  return (
    <div className="space-y-4 animate-page-in">
      {/* Aligned Header + Quick Actions */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#64748B]">
              Research Workspace
            </p>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset',
                isLiveConnected
                  ? 'bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]'
                  : 'bg-[#EDF6F7] text-[#0F766E] ring-[#C7E3E6]',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isLiveConnected ? 'bg-[#10B981]' : 'bg-[#0D9488]',
                )}
              />
              {isLiveConnected ? 'Connected' : 'Preview data'}
            </span>
          </div>
          <h1 className="mt-1 font-display text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] text-[#0E1F2F] leading-tight">
            Good morning, {firstName}
          </h1>
          <p className="mt-0.5 text-[12.5px] text-[#64748B]">
            {isLiveConnected
              ? 'Overview of your saved research cohorts, processed datasets, and agent activity.'
              : 'Spatial research overview with illustrative workspace preview data.'}
          </p>
        </div>

        {/* Aligned Quick Action Strip */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link to="/datasets">
            <Button variant="secondary" size="sm" className="h-9">
              <Upload className="h-3.5 w-3.5" />
              Upload dataset
            </Button>
          </Link>
          <Link to="/analysis">
            <Button variant="secondary" size="sm" className="h-9">
              <Microscope className="h-3.5 w-3.5" />
              Spatial analysis
            </Button>
          </Link>
          <Link to="/literature">
            <Button variant="secondary" size="sm" className="h-9 hidden sm:inline-flex">
              <BookOpen className="h-3.5 w-3.5" />
              Literature
            </Button>
          </Link>
          <Link to="/projects?new=1">
            <Button size="sm" className="h-9 bg-[#0E1F2F] hover:bg-[#193044] text-white">
              <Plus className="h-3.5 w-3.5" />
              New project
            </Button>
          </Link>
        </div>
      </div>

      {/* 4 Symmetric KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        <StatCard
          label="Research projects"
          value={projects.length}
          icon={FlaskConical}
          meta={`${activeProjects} active ${isLiveConnected ? 'cohorts' : '· sample'}`}
          className="stagger-1"
        />
        <StatCard
          label="Uploaded datasets"
          value={datasets.length}
          icon={Database}
          meta={isLiveConnected ? `${processedDatasets} processed` : 'Sample preview files'}
          className="stagger-2"
        />
        <StatCard
          label="Completed analyses"
          value={completedAnalyses}
          icon={Microscope}
          meta={isLiveConnected ? 'Processed datasets' : 'Preview summaries'}
          className="stagger-3"
        />
        <StatCard
          label="Active agent runs"
          value={runningAgents}
          icon={Bot}
          meta={`${agents.length} agents configured`}
          className="stagger-4"
        />
      </div>

      {/* Row 1 (Equal Height 7 + 5 Columns): Recent Projects + Gene Expression Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <Card className="lg:col-span-7 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-[#EEF2F6] px-5 py-3.5">
            <div>
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#0E1F2F]">
                Recent projects
              </h2>
              <p className="text-[11.5px] text-[#64748B]">Active tissue cohorts and datasets</p>
            </div>
            <Link
              to="/projects"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0E1F2F] hover:text-[#0D9488] transition-colors shrink-0"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse min-w-[500px]">
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-[10px] font-semibold uppercase tracking-[0.05em] text-[#64748B]">
                  <th className="py-2 px-5">Project</th>
                  <th className="py-2 px-3">Organism</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-5 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-[12px]">
                {projects.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 px-5 text-center text-[#64748B]">
                      No projects yet.{' '}
                      <Link
                        to="/projects?new=1"
                        className="font-semibold text-[#0D9488] hover:underline"
                      >
                        Create your first project
                      </Link>
                    </td>
                  </tr>
                ) : (
                  projects.slice(0, 4).map((p) => (
                    <tr key={p.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-2.5 px-5">
                        <Link
                          to={`/projects/${p.id}`}
                          className="font-semibold text-[#0E1F2F] hover:text-[#0D9488] transition-colors block truncate max-w-[240px]"
                        >
                          {p.name}
                        </Link>
                        <p className="text-[11px] text-[#64748B] truncate max-w-[240px]">
                          {p.tissueType} · {p.datasetCount} datasets
                        </p>
                      </td>
                      <td className="py-2.5 px-3 italic text-[#475569] whitespace-nowrap">
                        {p.organism}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="py-2.5 px-5 text-right text-[11.5px] text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatDate(p.updatedAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-auto border-t border-[#EEF2F6] bg-[#F8FAFC] px-5 py-2.5 flex items-center justify-between text-[11.5px] text-[#64748B]">
            <span className="tabular-nums">
              Showing {Math.min(4, projects.length)} of {projects.length} cohorts
            </span>
            <Link to="/datasets" className="font-medium text-[#0D9488] hover:text-[#0F766E]">
              Browse {datasets.length} datasets →
            </Link>
          </div>
        </Card>

        {/* Gene Expression Overview */}
        <Card className="lg:col-span-5 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-[#EEF2F6] px-5 py-3.5">
            <div>
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#0E1F2F]">
                Gene expression overview
              </h2>
              <p className="text-[11.5px] text-[#64748B]">Normalized region profile</p>
            </div>
            <span className="inline-flex items-center rounded-full border border-[#BFE0E4] bg-[#EDF6F7] px-2.5 py-0.5 text-[10.5px] font-medium text-[#0F766E] shrink-0">
              Preview
            </span>
          </div>

          <div className="p-4 flex-1 flex flex-col">
            <div className="min-h-[210px] flex-1">
              <PlotlyChart
                data={[
                  {
                    type: 'scatter',
                    mode: 'lines+markers',
                    x: regionTrendX,
                    y: regionTrendY,
                    fill: 'tozeroy',
                    fillcolor: 'rgba(13, 148, 136, 0.09)',
                    line: {
                      color: '#0B6E7D',
                      width: 2.5,
                      shape: 'spline',
                    },
                    marker: {
                      color: '#FFFFFF',
                      size: 7,
                      line: { color: '#0B6E7D', width: 2 },
                    },
                    hovertemplate: '<b>%{x}</b><br>Normalized: %{y:.2f}<extra>Preview</extra>',
                  },
                ]}
                layout={{
                  margin: { t: 10, r: 12, b: 30, l: 28 },
                  xaxis: {
                    showgrid: true,
                    gridcolor: '#EEF2F6',
                    zeroline: false,
                    tickfont: { size: 11, color: '#64748B' },
                  },
                  yaxis: {
                    range: [1.4, 4.7],
                    dtick: 1,
                    showgrid: true,
                    gridcolor: '#EEF2F6',
                    zeroline: false,
                    tickfont: { size: 11, color: '#64748B' },
                  },
                }}
                config={{ displayModeBar: false }}
              />
            </div>
          </div>
        </Card>
      </div>

      {/* Row 2 (Balanced 3-Column Equal Height 4 + 4 + 4): Activity, Agents, Cell Mix */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
        {/* Research Activity */}
        <Card className="lg:col-span-4 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-[#EEF2F6] px-5 py-3.5">
            <div>
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#0E1F2F]">
                Research activity
              </h2>
              <p className="text-[11.5px] text-[#64748B]">Recent workspace timeline</p>
            </div>
            <Link
              to="/projects"
              className="text-[11.5px] font-semibold text-[#0D9488] hover:text-[#0F766E] shrink-0"
            >
              Projects
            </Link>
          </div>

          <ul className="divide-y divide-[#EEF2F6] px-5 py-2 flex-1">
            {activities.slice(0, 5).map((act) => {
              const { Icon, cls } = getActivityStyle(act.type);
              return (
                <li
                  key={act.id}
                  className="flex items-center justify-between gap-3 py-2.5 group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 group-hover:scale-[1.04] ${cls}`}
                    >
                      <Icon className="h-[14px] w-[14px]" strokeWidth={1.7} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[#0E1F2F] truncate">
                        {act.title}
                      </p>
                      <p className="text-[11px] text-[#64748B] truncate">{act.description}</p>
                    </div>
                  </div>
                  <span className="text-[10.5px] text-[#94A3B8] whitespace-nowrap shrink-0">
                    {act.timestamp}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>

        {/* AI Agent Activity */}
        <Card className="lg:col-span-4 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-[#EEF2F6] px-5 py-3.5">
            <div>
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#0E1F2F]">
                AI agent activity
              </h2>
              <p className="text-[11.5px] text-[#64748B]">Multi-agent workflow status</p>
            </div>
            <Link
              to="/agents"
              className="text-[11.5px] font-semibold text-[#0D9488] hover:text-[#0F766E] shrink-0"
            >
              Monitor all
            </Link>
          </div>

          <ul className="divide-y divide-[#EEF2F6] px-5 py-2 flex-1">
            {agents
              .filter((a) => a.order !== 4)
              .map((agent) => (
                <li
                  key={agent.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-[#0E1F2F] truncate">
                      {agent.shortName} Agent
                    </p>
                    <p className="text-[11px] text-[#64748B] truncate">{agent.currentTask}</p>
                  </div>
                  <StatusBadge status={agent.status} />
                </li>
              ))}
          </ul>
        </Card>

        {/* Cell Population Mix */}
        <Card className="md:col-span-2 lg:col-span-4 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-2 border-b border-[#EEF2F6] px-5 py-3.5">
            <div className="min-w-0">
              <h2 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#0E1F2F]">
                Cell population mix
              </h2>
              <p className="text-[11px] text-[#64748B] truncate">
                {hoveredClusterId
                  ? cellClusters.find((c) => c.id === hoveredClusterId)?.markers.join(' · ')
                  : 'Hover a cluster to highlight share'}
              </p>
            </div>
            <Link
              to="/analysis"
              className="inline-flex items-center rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0E1F2F] hover:bg-[#EDF6F7] hover:text-[#0F766E] transition-colors tabular-nums shrink-0"
            >
              {hoveredClusterId
                ? `${formatNumber(cellClusters.find((c) => c.id === hoveredClusterId)?.count ?? 0)} · ${(cellClusters.find((c) => c.id === hoveredClusterId)?.percentage ?? 0).toFixed(1)}%`
                : `${formatNumber(totalSpots)} spots`}
            </Link>
          </div>

          <div className="p-5 flex-1 flex flex-col gap-3.5">
            {/* Segmented Stacked Composition Bar */}
            <div
              className="flex h-3 w-full overflow-hidden rounded-full bg-[#EEF2F6] gap-[2px]"
              role="img"
              aria-label="Cell population composition bar"
            >
              {cellClusters.map((c) => {
                const dimmed = hoveredClusterId !== null && hoveredClusterId !== c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onMouseEnter={() => setHoveredClusterId(c.id)}
                    onMouseLeave={() => setHoveredClusterId(null)}
                    title={`${c.name}: ${c.percentage.toFixed(1)}% (${formatNumber(c.count)} spots)`}
                    className={cn(
                      'h-full transition-all duration-200 cursor-pointer first:rounded-l-full last:rounded-r-full',
                      dimmed ? 'opacity-25' : 'opacity-100',
                    )}
                    style={{ width: `${c.percentage}%`, backgroundColor: c.color }}
                  />
                );
              })}
            </div>

            {/* Interactive Cluster Breakdown Rows */}
            <ul className="space-y-1 flex-1 flex flex-col justify-between">
              {cellClusters.map((c) => {
                const active = hoveredClusterId === c.id;
                const dimmed = hoveredClusterId !== null && !active;
                return (
                  <li
                    key={c.id}
                    onMouseEnter={() => setHoveredClusterId(c.id)}
                    onMouseLeave={() => setHoveredClusterId(null)}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-all duration-150 cursor-default',
                      active ? 'bg-[#EDF6F7]/75 ring-1 ring-[#BFE0E4]' : 'hover:bg-[#F6F8FB]',
                      dimmed && 'opacity-50',
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-[3px] shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <span className="text-[12px] font-medium text-[#0E1F2F] truncate">
                        {c.name}
                      </span>
                      <span className="hidden sm:inline-flex rounded bg-[#F1F5F9] px-1.5 py-[1px] text-[9.5px] font-semibold text-[#475569]">
                        {c.markers[0]}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="text-[10.5px] text-[#64748B]">
                        {formatNumber(c.count)}
                      </span>
                      <span className="w-8 text-right text-[12px] font-bold text-[#0E1F2F]">
                        {c.percentage.toFixed(0)}%
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </Card>
      </div>
    </div>
  );
}
