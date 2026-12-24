import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Database,
  FlaskConical,
  User,
  Microscope,
  FileText,
  Bot,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterDropdown } from '@/components/common/FilterDropdown';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/common/EmptyState';
import { formatDate, formatNumber } from '@/lib/utils';
import type { ProjectStatus } from '@/types';

type DetailTab = 'overview' | 'datasets' | 'analyses' | 'agents' | 'reports';

const tabs: { id: DetailTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'datasets', label: 'Datasets' },
  { id: 'analyses', label: 'Analyses' },
  { id: 'agents', label: 'Agent Activity' },
  { id: 'reports', label: 'Reports' },
];

export default function ProjectDetails() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { projects, datasets, agents, reports, updateProject, deleteProject } = useWorkspace();
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [deleteOpen, setDeleteOpen] = useState(false);

  const project = projects.find((p) => p.id === projectId) ?? projects[0];
  if (!project) {
    return (
      <EmptyState
        icon={FlaskConical}
        title="No project found"
        description="Return to Research Projects to create or select a study."
        action={
          <Link to="/projects">
            <Button size="sm">Back to Projects</Button>
          </Link>
        }
      />
    );
  }
  const linkedDatasets = datasets.filter((d) => d.projectId === project.id);
  const linkedReports = reports.filter((r) => r.projectId === project.id);

  return (
    <div className="space-y-4 animate-page-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0E1F2F] mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Research Projects
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[23px] sm:text-[25px] font-bold tracking-[-0.025em] text-[#0E1F2F] leading-tight">
              {project.name}
            </h1>
            <StatusBadge status={project.status} />
          </div>
          <p className="mt-0.5 text-[12.5px] text-[#64748B]">
            {project.tissueType} · <span className="italic">{project.organism}</span> ·{' '}
            {project.diseaseContext}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FilterDropdown
            value={project.status}
            onChange={(val) => {
              void updateProject(project.id, { status: val as ProjectStatus });
            }}
            options={[
              { label: 'Active', value: 'Active' },
              { label: 'In Review', value: 'In Review' },
              { label: 'Completed', value: 'Completed' },
              { label: 'Draft', value: 'Draft' },
            ]}
          />
          <Link to="/datasets">
            <Button variant="secondary" size="sm">
              <Database className="h-3.5 w-3.5" />
              Datasets
            </Button>
          </Link>
          <Link to="/analysis">
            <Button variant="accent" size="sm">
              <Microscope className="h-3.5 w-3.5" />
              Analyze
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="iconSm"
            aria-label="Delete project"
            onClick={() => setDeleteOpen(true)}
            className="text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-[#E6ECF2] overflow-x-auto">
        <nav className="flex gap-1 min-w-max" aria-label="Project sections">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-[#0E1F2F]' : 'text-[#64748B] hover:text-[#0E1F2F]'
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-t bg-[#0D9488]" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-fade-in">
          <Card className="lg:col-span-8 p-5 space-y-5">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[#64748B]">
                Study Description
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">{project.description}</p>
            </div>
            <div className="border-t border-[#E6ECF2] pt-4">
              <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[#64748B]">
                Primary Research Objective
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#334155]">{project.objective}</p>
            </div>
            <div className="border-t border-[#E6ECF2] pt-4">
              <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[#64748B] mb-2">
                Classification Tags
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {project.tags.map((tag) => (
                  <Badge key={tag} variant="mono">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          </Card>

          <Card className="lg:col-span-4 p-5 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.05em] text-[#64748B]">
              Project Metadata
            </h2>
            <dl className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                  <User className="h-3.5 w-3.5" /> Lead Investigator
                </dt>
                <dd className="font-medium text-[#0E1F2F]">{project.leadInvestigator}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                  <Database className="h-3.5 w-3.5" /> Associated Datasets
                </dt>
                <dd className="font-semibold text-[#0E1F2F] tabular-nums">
                  {linkedDatasets.length || project.datasetCount}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                  <FlaskConical className="h-3.5 w-3.5" /> Analyses Run
                </dt>
                <dd className="font-semibold text-[#0E1F2F] tabular-nums">
                  {project.analysisCount}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                  <Calendar className="h-3.5 w-3.5" /> Created
                </dt>
                <dd className="text-[#334155] tabular-nums">
                  {formatDate(project.createdAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="inline-flex items-center gap-1.5 text-[#64748B]">
                  <Calendar className="h-3.5 w-3.5" /> Last Updated
                </dt>
                <dd className="text-[#334155] tabular-nums">
                  {formatDate(project.updatedAt)}
                </dd>
              </div>
            </dl>
          </Card>
        </div>
      )}

      {activeTab === 'datasets' && (
        <Card className="p-0 overflow-hidden animate-fade-in">
          {linkedDatasets.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Database}
                title="No linked preview datasets"
                description="Use the Datasets page to validate a local spatial transcriptomics file for this project."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-[#E6ECF2] bg-[#F6F8FB]/80 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                    <th className="py-2.5 px-4">Dataset Name</th>
                    <th className="py-2.5 px-3">Format</th>
                    <th className="py-2.5 px-3 text-right">Spots</th>
                    <th className="py-2.5 px-3 text-right">Size</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2] text-xs">
                  {linkedDatasets.map((ds) => (
                    <tr key={ds.id} className="hover:bg-[#F6F8FB]">
                      <td className="py-3 px-4 font-medium text-[#0E1F2F]">{ds.name}</td>
                      <td className="py-3 px-3">
                        <Badge variant="mono">{ds.format}</Badge>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatNumber(ds.spotsCount)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">{ds.sizeLabel}</td>
                      <td className="py-3 px-4 text-right">
                        <StatusBadge status={ds.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'analyses' && (
        <Card className="p-5 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#0E1F2F]">
                Spatial Microenvironment Analysis Preview
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Inspect gene expression heatmaps, cell population clusters, and neighborhood enrichment.
              </p>
            </div>
            <Link to="/analysis">
              <Button variant="accent" size="sm">
                <Microscope className="h-3.5 w-3.5" />
                Launch Workspace
              </Button>
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: 'Gene Expression', value: 'EPCAM, COL1A1, CD3D+' },
              { label: 'Cell Clusters', value: '5 Annotated Niches' },
              { label: 'Spatial Enrichment', value: 'TLS Co-localization +14.2' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-md border border-[#E6ECF2] bg-[#F6F8FB] p-3"
              >
                <p className="text-[11px] font-medium text-[#64748B]">{item.label}</p>
                <p className="mt-1 text-xs font-semibold text-[#0E1F2F]">{item.value}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {activeTab === 'agents' && (
        <Card className="p-0 overflow-hidden animate-fade-in">
          <ul className="divide-y divide-[#E6ECF2]">
            {agents.map((a) => (
              <li
                key={a.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 hover:bg-[#F6F8FB]"
              >
                <div className="flex items-start gap-2.5">
                  <Bot className="h-4 w-4 text-[#0D9488] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-[#0E1F2F]">{a.name}</p>
                    <p className="text-[11px] text-[#64748B]">{a.outputSummary}</p>
                  </div>
                </div>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {activeTab === 'reports' && (
        <div className="space-y-3 animate-fade-in">
          {linkedReports.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="No reports drafted yet"
              description="Visit the Research Reports page to review structured illustrative report templates."
            />
          ) : (
            linkedReports.map((r) => (
              <Card key={r.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#0E1F2F]">{r.title}</h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {r.sections.length} sections · Generated {formatDate(r.generatedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <StatusBadge status={r.status} />
                  <Link to="/reports">
                    <Button variant="secondary" size="sm">
                      Open Report
                    </Button>
                  </Link>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      <ConfirmationDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          void deleteProject(project.id).then(() => navigate('/projects', { replace: true }));
        }}
        title="Delete research project?"
        description={`Delete "${project.name}" and its linked metadata records? This action cannot be undone.`}
        confirmLabel="Delete Project"
        destructive
      />
    </div>
  );
}
