import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileDown,
  Calendar,
  User,
  BookOpen,
  FileText,
  Copy,
  Check,
  Search,
  Printer,
  Plus,
  Loader2,
  Zap,
  Sparkles,
  FileCode2,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { ReportCard } from '@/components/reports/ReportCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterDropdown } from '@/components/common/FilterDropdown';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useWorkspace } from '@/context/WorkspaceContext';
import {
  downloadJson,
  exportReportToMarkdown,
  exportReportToPdf,
} from '@/utils/exporters';
import { formatDate, formatNumber, cn } from '@/lib/utils';
import type { ReportStatus, ResearchReport } from '@/types';

const STATUS_OPTIONS: ReportStatus[] = ['Draft', 'In Review', 'Finalized'];

export default function Reports() {
  const {
    isLiveConnected,
    projects,
    datasets,
    reports,
    profile,
    addReport,
    compileReportFromWorkspace,
    updateReportStatus,
    deleteReport,
    runLiveAgentWorkflow,
    showToast,
  } = useWorkspace();

  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string>(
    searchParams.get('reportId') ?? reports[0]?.id ?? '',
  );
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [copied, setCopied] = useState(false);

  const [genOpen, setGenOpen] = useState(false);
  const [genMode, setGenMode] = useState<'instant' | 'fresh'>('instant');
  const [genProjectId, setGenProjectId] = useState<string>(projects[0]?.id ?? '');
  const [genDatasetId, setGenDatasetId] = useState<string>(datasets[0]?.id ?? '');
  const [genTitle, setGenTitle] = useState('');
  const [genQuestion, setGenQuestion] = useState<string>(
    'Evaluate cellular neighborhoods, immune infiltration, and pathway evidence in the selected cohort.',
  );
  const [generating, setGenerating] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ResearchReport | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const rid = searchParams.get('reportId');
    if (rid && reports.some((r) => r.id === rid)) {
      setSelectedId(rid);
    }
  }, [searchParams, reports]);

  useEffect(() => {
    if (!genProjectId && projects[0]?.id) {
      setGenProjectId(projects[0].id);
    }
  }, [genProjectId, projects]);

  const filteredReports = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.projectName.toLowerCase().includes(q) ||
        r.datasetName.toLowerCase().includes(q)
      );
    });
  }, [reports, deferredQuery, statusFilter]);

  const activeReport = useMemo(
    () => filteredReports.find((r) => r.id === selectedId) ?? filteredReports[0] ?? null,
    [filteredReports, selectedId],
  );

  const currentSectionId =
    activeSectionId && activeReport?.sections.some((s) => s.id === activeSectionId)
      ? activeSectionId
      : activeReport?.sections[0]?.id ?? '';

  const handleSelectReport = useCallback(
    (report: ResearchReport) => {
      setSelectedId(report.id);
      setActiveSectionId(report.sections[0]?.id ?? '');
      if (searchParams.get('reportId')) {
        setSearchParams({}, { replace: true });
      }
    },
    [searchParams, setSearchParams],
  );

  const handleCopySummary = useCallback(() => {
    if (!activeReport) return;
    const summary = [
      activeReport.title,
      `Project: ${activeReport.projectName}`,
      `Dataset: ${activeReport.datasetName}`,
      `Generated: ${formatDate(activeReport.generatedAt)}`,
      '',
      ...activeReport.sections.map((s) => `${s.number}. ${s.title}\n${s.content}`),
    ].join('\n');

    navigator.clipboard?.writeText(summary).catch(() => {});
    setCopied(true);
    showToast('Report summary copied.');
    window.setTimeout(() => setCopied(false), 2000);
  }, [activeReport, showToast]);

  const scrollToSection = useCallback((sectionId: string) => {
    setActiveSectionId(sectionId);
    const el = document.getElementById(`report-sec-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleExportPdf = useCallback(() => {
    if (!activeReport) return;
    exportReportToPdf(activeReport);
    showToast(`Exported "${activeReport.title}" as aligned A4 PDF.`);
  }, [activeReport, showToast]);

  const handleExportMarkdown = useCallback(() => {
    if (!activeReport) return;
    exportReportToMarkdown(activeReport);
    showToast('Report Markdown (.md) exported.');
  }, [activeReport, showToast]);

  const handleExportJson = useCallback(() => {
    if (!activeReport) return;
    const slug = activeReport.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .slice(0, 48);
    downloadJson(`${slug || 'report'}.json`, activeReport);
    showToast('Report JSON exported.');
  }, [activeReport, showToast]);

  const handleStatusChange = useCallback(
    async (nextStatus: string) => {
      if (!activeReport) return;
      try {
        await updateReportStatus(activeReport.id, nextStatus as ReportStatus);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update report status.');
      }
    },
    [activeReport, updateReportStatus, showToast],
  );

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteReport(deleteTarget.id);
      if (selectedId === deleteTarget.id) {
        setSelectedId('');
      }
      setDeleteTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete report.');
    } finally {
      setDeleting(false);
    }
  };

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetProj = projects.find((p) => p.id === genProjectId) ?? projects[0];
    const targetDs = datasets.find((d) => d.id === genDatasetId);
    const q =
      genQuestion.trim() || 'Synthesize spatial neighborhood and literature evidence.';

    setGenerating(true);
    try {
      if (genMode === 'instant') {
        const compiled = await compileReportFromWorkspace({
          projectId: targetProj?.id ?? '',
          datasetId: targetDs?.id,
          researchQuestion: q,
          reportTitle: genTitle.trim() || undefined,
          status: 'Finalized',
        });
        setSelectedId(compiled.id);
        setActiveSectionId(compiled.sections[0]?.id ?? '');
        setGenOpen(false);
        return;
      }

      let synthesisText =
        'Preview synthesis compiled from workspace cohort metadata and attached dataset summary.';
      let supportingCount = 0;
      let conflictingCount = 0;
      let indirectCount = 0;
      let validityRate = 100;
      let refItems: Array<Record<string, unknown>> = [];
      let limitationsText =
        'Review cohort metadata and validate computational associations experimentally.';

      if (isLiveConnected) {
        const res = await runLiveAgentWorkflow({
          projectId: targetProj?.id,
          datasetId: targetDs?.id,
          researchQuestion: q,
        });
        const sum = res.research_summary;
        const cit = res.citation_report;
        synthesisText = String(sum.executive_summary || synthesisText);
        supportingCount = Number(sum.supporting_evidence_count ?? 0);
        conflictingCount = Number(sum.conflicting_evidence_count ?? 0);
        indirectCount = Number(sum.indirect_evidence_count ?? 0);
        validityRate = Math.round(Number(cit.citation_validity_rate ?? 1) * 100);
        refItems = Array.isArray(sum.references)
          ? (sum.references as Array<Record<string, unknown>>)
          : [];
        if (Array.isArray(sum.limitations) && sum.limitations.length > 0) {
          limitationsText = sum.limitations.map(String).join(' ');
        }
      }

      const generatedAt = new Date().toISOString().slice(0, 10);
      const saved = await addReport({
        id: `rep-${Date.now()}`,
        title:
          genTitle.trim() ||
          `${targetProj?.name ?? 'Spatial Cohort'} · Research Report`,
        projectId: targetProj?.id ?? 'proj-1',
        projectName: targetProj?.name ?? 'Spatial Workspace',
        datasetName: targetDs?.name ?? 'Literature-Grounded Synthesis',
        generatedAt,
        status: isLiveConnected ? 'Finalized' : 'Draft',
        author: profile.fullName,
        wordCount: synthesisText.split(/\s+/).length + 260,
        citationCount: refItems.length,
        sections: [
          {
            id: 'obj',
            number: 1,
            title: 'Research Objective',
            content: q,
          },
          {
            id: 'ds',
            number: 2,
            title: 'Dataset Description',
            content: targetDs
              ? `${targetDs.name} (${targetDs.format}, ${targetDs.sizeLabel}) · Tissue: ${targetDs.tissueType}, Organism: ${targetDs.organism}. ${targetDs.summary}`
              : 'Synthesized directly from retrieved peer-reviewed literature context.',
          },
          {
            id: 'meth',
            number: 3,
            title: 'Methodology',
            content:
              'Combined dataset header/tabular processing with literature retrieval, biological entity query planning, context verification, and reference provenance auditing.',
          },
          {
            id: 'ge',
            number: 4,
            title: 'Gene Expression Findings',
            content: targetDs?.analysis?.genes?.length
              ? targetDs.analysis.genes
                  .slice(0, 5)
                  .map((g) => `${g.symbol}: mean ${g.meanValue}, ${g.expressingPct}% positive spots`)
                  .join('; ')
              : 'No gene expression matrix summary computed for the selected dataset.',
          },
          {
            id: 'cp',
            number: 5,
            title: 'Cell Population Analysis',
            content: targetDs?.analysis?.clusters?.length
              ? targetDs.analysis.clusters
                  .map((c) => `${c.name}: ${formatNumber(c.count)} (${c.percentage}%)`)
                  .join('; ')
              : 'Evaluated from available dataset cell-type annotations and literature metadata.',
          },
          {
            id: 'sn',
            number: 6,
            title: 'Spatial Neighborhood Analysis',
            content: targetDs?.analysis?.coOccurrence?.length
              ? targetDs.analysis.coOccurrence
                  .map((co) => `${co.pair} (${co.interaction}, score ${co.zScore})`)
                  .join('; ')
              : 'Spatial themes extracted from retrieved publication neighborhood evidence.',
          },
          {
            id: 'lit',
            number: 7,
            title: 'Literature Evidence',
            content: synthesisText,
            highlights: [
              { label: 'Supporting', value: String(supportingCount) },
              { label: 'Conflicting', value: String(conflictingCount) },
              { label: 'Indirect', value: String(indirectCount) },
              { label: 'Verified Refs', value: String(refItems.length) },
            ],
          },
          {
            id: 'val',
            number: 8,
            title: 'Evidence Validation',
            content: `Citation validity check: ${validityRate}% verified against retrieved source metadata.`,
          },
          {
            id: 'lim',
            number: 9,
            title: 'Limitations',
            content: limitationsText,
          },
          {
            id: 'ref',
            number: 10,
            title: 'References',
            content:
              refItems.length > 0
                ? refItems
                    .map(
                      (r, idx) =>
                        `[${idx + 1}] ${r.title ?? 'Reference'} (${r.journal ?? ''} ${r.publication_year ?? ''}) ${r.pmid ? `PMID:${r.pmid}` : r.doi ? `DOI:${r.doi}` : ''}`,
                    )
                    .join(' | ')
                : 'No external references linked in this pass.',
          },
        ],
      });
      setSelectedId(saved.id);
      setActiveSectionId(saved.sections[0]?.id ?? '');
      setGenOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate research report.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-3 animate-page-in">
      <div className="no-print">
        <PageHeader
          title="Research Reports"
          description="Structured 10-section cohort reports with instant compile and export."
          badge={`${reports.length} Reports`}
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="secondary" size="sm" onClick={() => setGenOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                New
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!activeReport}
                onClick={() => window.print()}
                title="Print report"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!activeReport}
                onClick={handleCopySummary}
                title="Copy report summary"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#059669]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!activeReport}
                onClick={handleExportMarkdown}
              >
                <FileCode2 className="h-3.5 w-3.5" />
                MD
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!activeReport}
                onClick={handleExportJson}
              >
                <FileDown className="h-3.5 w-3.5" />
                JSON
              </Button>
              <Button
                variant="accent"
                size="sm"
                disabled={!activeReport}
                onClick={handleExportPdf}
              >
                <FileDown className="h-3.5 w-3.5" />
                PDF
              </Button>
            </div>
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        <div className="no-print lg:col-span-4 lg:sticky lg:top-[72px] space-y-2">
          <Card className="p-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search reports..."
                  aria-label="Search reports"
                  className="h-8.5 w-full rounded-lg border border-[#E6ECF2] bg-[#F4F7FA] pl-8 pr-2.5 text-[12px] text-[#0E1F2F] placeholder:text-[#94A3B8] focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/15"
                />
              </div>

              <FilterDropdown
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { label: 'All', value: 'ALL' },
                  { label: 'Finalized', value: 'Finalized' },
                  { label: 'In Review', value: 'In Review' },
                  { label: 'Draft', value: 'Draft' },
                ]}
              />
            </div>
          </Card>

          <div className="space-y-1.5 lg:max-h-[calc(100vh-195px)] lg:overflow-y-auto lg:pr-0.5">
            {filteredReports.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No matching reports"
                description="Create a report or adjust filters to inspect stored findings."
              />
            ) : (
              filteredReports.map((report) => (
                <ReportCard
                  key={report.id}
                  report={report}
                  selected={report.id === activeReport?.id}
                  onView={handleSelectReport}
                  onDelete={
                    isLiveConnected || !report.id.startsWith('rep-0')
                      ? (r) => setDeleteTarget(r)
                      : undefined
                  }
                />
              ))
            )}
          </div>
        </div>

        {activeReport ? (
          <Card className="print-report-sheet lg:col-span-8 overflow-hidden">
            <div className="h-[3px] w-full bg-gradient-to-r from-[#0E1F2F] via-[#0D9488] to-[#38BDF8]" />

            <div className="border-b border-[#E6ECF2] bg-[#F8FAFC] px-5 py-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Badge variant="navy" className="rounded-full px-2 py-0 text-[10px]">
                    {isLiveConnected ? 'Saved' : 'Preview'}
                  </Badge>
                  <StatusBadge status={activeReport.status} />
                  <span className="hidden sm:inline text-[11px] text-[#64748B] tabular-nums">
                    {activeReport.sections.length} sec · {formatNumber(activeReport.wordCount)} words ·{' '}
                    {activeReport.citationCount} refs
                  </span>
                </div>

                <div className="no-print shrink-0">
                  <FilterDropdown
                    value={activeReport.status}
                    onChange={handleStatusChange}
                    options={STATUS_OPTIONS.map((st) => ({ label: st, value: st }))}
                  />
                </div>
              </div>

              <h2 className="text-[16.5px] font-bold tracking-[-0.02em] text-[#0E1F2F] leading-snug">
                {activeReport.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#475569]">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <User className="h-3 w-3 text-[#64748B] shrink-0" />
                  <span className="truncate font-medium text-[#0E1F2F]">{activeReport.author}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <FileText className="h-3 w-3 text-[#33638F] shrink-0" />
                  <span className="truncate">{activeReport.projectName}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <BookOpen className="h-3 w-3 text-[#0D9488] shrink-0" />
                  <span className="truncate">{activeReport.datasetName}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="h-3 w-3 text-[#94A3B8] shrink-0" />
                  <span>{formatDate(activeReport.generatedAt)}</span>
                </span>
              </div>

              <div className="no-print flex flex-wrap gap-1 pt-0.5">
                {activeReport.sections.map((section) => {
                  const isActive = section.id === currentSectionId;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      onClick={() => scrollToSection(section.id)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors cursor-pointer',
                        isActive
                          ? 'border-[#0D9488] bg-[#EDF6F7] text-[#0F766E]'
                          : 'border-[#E6ECF2] bg-white text-[#475569] hover:border-[#BFE0E4] hover:text-[#0F766E]',
                      )}
                    >
                      <span
                        className={cn(
                          'text-[9.5px] font-semibold tabular-nums',
                          isActive ? 'text-[#0D9488]' : 'text-[#94A3B8]',
                        )}
                      >
                        {section.number}.
                      </span>
                      <span className="truncate max-w-[140px]">{section.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="divide-y divide-[#EEF2F6]">
              {activeReport.sections.map((section) => {
                const isActive = section.id === currentSectionId;
                return (
                  <section
                    key={section.id}
                    id={`report-sec-${section.id}`}
                    onClick={() => setActiveSectionId(section.id)}
                    className={cn(
                      'print-report-section px-5 py-3 scroll-mt-20 border-l-[3px] transition-colors cursor-pointer',
                      isActive
                        ? 'border-l-[#0D9488] bg-[#EDF6F7]/25'
                        : 'border-l-transparent hover:bg-[#F8FAFC]/70',
                    )}
                  >
                    <h3 className="flex items-center gap-2 text-[13px] font-semibold text-[#0E1F2F]">
                      <span
                        className={cn(
                          'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[10px] font-semibold tabular-nums transition-colors',
                          isActive
                            ? 'bg-[#0D9488] text-white'
                            : 'bg-[#EDF6F7] text-[#0F766E]',
                        )}
                      >
                        {section.number}
                      </span>
                      <span>{section.title}</span>
                    </h3>

                    <p className="mt-1.5 pl-7 text-[12px] leading-[1.58] text-[#475569]">
                      {section.content}
                    </p>

                    {section.highlights && (
                      <div className="mt-2 pl-7 grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {section.highlights.map((h) => (
                          <div
                            key={h.label}
                            className="rounded-lg border border-[#E6ECF2] bg-[#F6F8FB] px-2.5 py-1.5 transition-colors hover:border-[#BFE0E4]"
                          >
                            <p className="text-[9.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                              {h.label}
                            </p>
                            <p className="text-[13px] font-bold text-[#0E1F2F] tabular-nums">
                              {h.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </Card>
        ) : (
          <Card className="lg:col-span-8 p-8">
            <EmptyState
              icon={FileText}
              title="No report selected"
              description="Click New Report to instantly compile findings from your cohort, dataset, and recent literature."
              action={
                <Button variant="accent" size="sm" onClick={() => setGenOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  New Report
                </Button>
              }
            />
          </Card>
        )}
      </div>

      {/* Generate / Compile Report Dialog */}
      <Dialog
        open={genOpen}
        onClose={() => !generating && setGenOpen(false)}
        title="Compile Research Report"
        description="Assemble a structured 10-section cohort report either instantly from stored analysis & citations or via fresh literature synthesis."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleGenerateReport} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setGenMode('instant')}
              className={cn(
                'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer',
                genMode === 'instant'
                  ? 'border-[#0D9488] bg-[#EDF6F7]/50 ring-1 ring-[#0D9488]/20'
                  : 'border-[#E6ECF2] bg-white hover:border-[#CBD5E1]',
              )}
            >
              <Zap className="h-4 w-4 text-[#0D9488] shrink-0 mt-0.5" />
              <div>
                <p className="text-[12px] font-semibold text-[#0E1F2F]">Instant Compile</p>
                <p className="text-[10.5px] text-[#64748B] leading-snug mt-0.5">
                  Reuses analyzed dataset &amp; saved evidence (&lt;1s)
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setGenMode('fresh')}
              className={cn(
                'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all cursor-pointer',
                genMode === 'fresh'
                  ? 'border-[#0D9488] bg-[#EDF6F7]/50 ring-1 ring-[#0D9488]/20'
                  : 'border-[#E6ECF2] bg-white hover:border-[#CBD5E1]',
              )}
            >
              <Sparkles className="h-4 w-4 text-[#33638F] shrink-0 mt-0.5" />
              <div>
                <p className="text-[12px] font-semibold text-[#0E1F2F]">Fresh Synthesis</p>
                <p className="text-[10.5px] text-[#64748B] leading-snug mt-0.5">
                  Queries external literature &amp; agent workflow
                </p>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
                Project
              </label>
              <FilterDropdown
                value={genProjectId || projects[0]?.id || ''}
                onChange={setGenProjectId}
                options={
                  projects.length > 0
                    ? projects.map((p) => ({ label: p.name, value: p.id }))
                    : [{ label: 'Default Workspace', value: '' }]
                }
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
                Dataset
              </label>
              <FilterDropdown
                value={genDatasetId}
                onChange={setGenDatasetId}
                options={[
                  { label: 'Literature Only', value: '' },
                  ...datasets.map((d) => ({ label: d.name, value: d.id })),
                ]}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
              Report Title (Optional)
            </label>
            <Input
              value={genTitle}
              onChange={(e) => setGenTitle(e.target.value)}
              placeholder="e.g., Lung Microenvironment Neighborhood Summary"
            />
          </div>

          <div>
            <label className="block text-[11.5px] font-semibold text-[#334155] mb-1">
              Research Question / Objective
            </label>
            <Input
              value={genQuestion}
              onChange={(e) => setGenQuestion(e.target.value)}
              placeholder="e.g., Evaluate CXCL13+ CD8+ T cell niches and pathway evidence..."
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E6ECF2]">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={generating}
              onClick={() => setGenOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="accent" size="sm" disabled={generating}>
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : genMode === 'instant' ? (
                <Zap className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {generating
                ? genMode === 'instant'
                  ? 'Compiling...'
                  : 'Synthesizing...'
                : genMode === 'instant'
                  ? 'Compile Instantly'
                  : 'Run & Compile'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Research Report"
        description={`Remove "${deleteTarget?.title ?? ''}" from saved reports? This cannot be undone.`}
        confirmLabel={deleting ? 'Deleting...' : 'Delete'}
        destructive
      />
    </div>
  );
}
