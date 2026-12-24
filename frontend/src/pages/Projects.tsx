import { useMemo, useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, LayoutGrid, List, FolderKanban, Download } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { SearchInput } from '@/components/common/SearchInput';
import { FilterDropdown } from '@/components/common/FilterDropdown';
import { EmptyState } from '@/components/common/EmptyState';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { useWorkspace } from '@/context/WorkspaceContext';
import { downloadCsv } from '@/utils/exporters';
import { formatDate } from '@/lib/utils';
import { Link } from 'react-router-dom';
import type { ProjectStatus } from '@/types';

export default function Projects() {
  const { projects, addProject, profile, isLoadingData, isLiveConnected, showToast } =
    useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const [saving, setSaving] = useState(false);

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<string>(
    searchParams.get('status') ?? 'ALL',
  );
  const [sortBy, setSortBy] = useState<'updatedAt' | 'name' | 'datasetCount'>('updatedAt');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');

  // Create form fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [objective, setObjective] = useState('');
  const [tissueType, setTissueType] = useState('');
  const [organism, setOrganism] = useState('Homo sapiens');
  const [diseaseContext, setDiseaseContext] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const qParam = searchParams.get('q');
    const stParam = searchParams.get('status');
    if (qParam !== null) setQuery(qParam);
    setStatusFilter(stParam || 'ALL');
    if (searchParams.get('new') === '1') setCreateOpen(true);
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.tissueType.toLowerCase().includes(q) ||
          p.organism.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'datasetCount') return b.datasetCount - a.datasetCount;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [projects, query, statusFilter, sortBy]);

  const handleCloseDialog = () => {
    setCreateOpen(false);
    setFormError(null);
    if (searchParams.has('new')) {
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !tissueType.trim()) {
      setFormError('Project name and tissue type are required.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await addProject({
        name: name.trim(),
        description:
          description.trim() ||
          'Spatially resolved cohort initialized in workspace.',
        objective:
          objective.trim() ||
          'Explore cellular neighborhood organization and tissue microenvironment patterns.',
        tissueType: tissueType.trim(),
        organism: organism.trim() || 'Homo sapiens',
        diseaseContext: diseaseContext.trim() || 'Research Cohort',
        status: 'Active' as ProjectStatus,
        leadInvestigator: profile.fullName,
        tags: ['Spatial', tissueType.trim().split(' ')[0]],
      });

      setName('');
      setDescription('');
      setObjective('');
      setTissueType('');
      setOrganism('Homo sapiens');
      setDiseaseContext('');
      handleCloseDialog();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create project.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportProjects = () => {
    downloadCsv(
      'spatialbioai_projects.csv',
      ['ID', 'Project Name', 'Tissue Type', 'Organism', 'Context', 'Datasets', 'Status', 'Updated'],
      filtered.map((p) => [
        p.id,
        p.name,
        p.tissueType,
        p.organism,
        p.diseaseContext,
        p.datasetCount,
        p.status,
        p.updatedAt,
      ]),
    );
    showToast(`Exported ${filtered.length} project record(s) as CSV.`);
  };

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        title="Research Projects"
        description="Spatial transcriptomics studies and tissue cohorts."
        badge={`${projects.length}`}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={filtered.length === 0}
              onClick={handleExportProjects}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New Project
            </Button>
          </div>
        }
      />

      {/* Toolbar */}
      <Card className="p-3.5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search projects, tissues, organisms, or tags..."
          className="w-full md:max-w-sm"
          ariaLabel="Search research projects"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { label: 'All Statuses', value: 'ALL' },
              { label: 'Active', value: 'Active' },
              { label: 'Completed', value: 'Completed' },
              { label: 'In Review', value: 'In Review' },
              { label: 'Draft', value: 'Draft' },
            ]}
          />
          <FilterDropdown
            label="Sort"
            value={sortBy}
            onChange={(v) => setSortBy(v as typeof sortBy)}
            options={[
              { label: 'Last Updated', value: 'updatedAt' },
              { label: 'Project Name', value: 'name' },
              { label: 'Dataset Count', value: 'datasetCount' },
            ]}
          />

          <div className="inline-flex rounded-md border border-[#E6ECF2] bg-[#F6F8FB] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`rounded p-1.5 transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-[#0E1F2F] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0E1F2F]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              className={`rounded p-1.5 transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-[#0E1F2F] shadow-xs'
                  : 'text-[#64748B] hover:text-[#0E1F2F]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Card>

      {/* Results */}
      {isLoadingData ? (
        <Card className="p-4">
          <div className="space-y-3 animate-pulse">
            <div className="h-24 rounded-lg bg-[#EEF2F6]" />
            <div className="h-24 rounded-lg bg-[#EEF2F6]" />
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No matching research projects"
          description="No cohorts match your current search or status filter. Reset filters or create a new preview project."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('');
                setStatusFilter('ALL');
              }}
            >
              Clear Filters
            </Button>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead>
                <tr className="border-b border-[#E6ECF2] bg-[#F6F8FB]/80 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                  <th className="py-2.5 px-4">Project</th>
                  <th className="py-2.5 px-3">Tissue Type</th>
                  <th className="py-2.5 px-3">Organism</th>
                  <th className="py-2.5 px-3 text-right">Datasets</th>
                  <th className="py-2.5 px-3">Created</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2] text-xs">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F6F8FB] transition-colors">
                    <td className="py-3 px-4">
                      <Link
                        to={`/projects/${p.id}`}
                        className="font-semibold text-[#0E1F2F] hover:text-[#0D9488]"
                      >
                        {p.name}
                      </Link>
                      <p className="text-[11px] text-[#64748B] truncate max-w-[260px]">
                        {p.diseaseContext}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-[#334155]">{p.tissueType}</td>
                    <td className="py-3 px-3 italic text-[#64748B]">{p.organism}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{p.datasetCount}</td>
                    <td className="py-3 px-3 text-[#64748B] tabular-nums">
                      {formatDate(p.createdAt)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/projects/${p.id}`}
                        className="text-xs font-medium text-[#0D9488] hover:text-[#0F766E]"
                      >
                        View Project
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Create Project Dialog */}
      <Dialog
        open={createOpen}
        onClose={handleCloseDialog}
        title="Create Research Project"
        description={
          isLiveConnected
            ? 'Save a new spatial transcriptomics study to your connected workspace.'
            : 'Define a spatial transcriptomics cohort inside the preview workspace.'
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateSubmit} noValidate className="space-y-3">
          {formError && (
            <div className="rounded-md border border-[#EF4444]/30 bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
              Project Name <span className="text-[#DC2626]">*</span>
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Melanoma Immune Margin Atlas"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
                Tissue Type <span className="text-[#DC2626]">*</span>
              </label>
              <Input
                value={tissueType}
                onChange={(e) => setTissueType(e.target.value)}
                placeholder="e.g., Human Skin Tissue"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
                Organism
              </label>
              <Input
                value={organism}
                onChange={(e) => setOrganism(e.target.value)}
                placeholder="Homo sapiens"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
              Description
            </label>
            <Textarea
              rows={2}
              className="min-h-[62px]"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of the spatial cohort and microenvironment scope..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
                Research Objective
              </label>
              <Input
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="e.g., Map CD8+ T-cell infiltration"
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
                Disease / Context
              </label>
              <Input
                value={diseaseContext}
                onChange={(e) => setDiseaseContext(e.target.value)}
                placeholder="e.g., Cutaneous Melanoma"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-[#E6ECF2]">
            <Button type="button" variant="secondary" size="sm" onClick={handleCloseDialog}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" size="sm" disabled={saving}>
              {saving ? 'Saving...' : 'Create Project'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
