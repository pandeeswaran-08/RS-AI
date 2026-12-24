import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Play,
  Trash2,
  Clock,
  Terminal,
  CheckCircle2,
  Bot,
  Loader2,
  FileText,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { AgentStatusCard } from '@/components/agents/AgentStatusCard';
import { AgentFlowCanvas } from '@/components/agents/AgentFlowCanvas';
import { StructuredAnswer } from '@/components/literature/StructuredAnswer';
import { FilterDropdown } from '@/components/common/FilterDropdown';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useWorkspace } from '@/context/WorkspaceContext';
import type { ApiAgentRunExecutionData } from '@/services/api';
import { cn } from '@/lib/utils';

export default function Agents() {
  const navigate = useNavigate();
  const {
    isLiveConnected,
    projects,
    datasets,
    agents,
    agentLogs,
    profile,
    triggerAgentPreviewRun,
    runLiveAgentWorkflow,
    addReport,
    clearAgentLogs,
    showToast,
  } = useWorkspace();

  const [selectedAgentId, setSelectedAgentId] = useState<string>(agents[0]?.id ?? '');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id ?? '');
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(datasets[0]?.id ?? '');
  const [question, setQuestion] = useState<string>(
    'Characterize cellular neighborhood organization and pathway evidence in tumor microenvironments.',
  );
  const [isTriggering, setIsTriggering] = useState(false);
  const [lastExecution, setLastExecution] = useState<ApiAgentRunExecutionData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandSynthesis, setExpandSynthesis] = useState(false);

  const activeProjectId =
    selectedProjectId && projects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : projects[0]?.id ?? '';
  const activeDatasetId =
    selectedDatasetId && datasets.some((d) => d.id === selectedDatasetId)
      ? selectedDatasetId
      : '';

  const selectedAgent = agents.find((a) => a.id === selectedAgentId) ?? agents[0];
  const totalLatency = agents.reduce((acc, a) => acc + a.durationSec, 0);
  const completedCount = agents.filter((a) => a.status === 'Completed').length;
  const runningCount = agents.filter((a) => a.status === 'Running').length;
  const queuedCount = agents.filter((a) => a.status === 'Queued' || a.status === 'Idle').length;
  const completionPct = agents.length ? Math.round((completedCount / agents.length) * 100) : 0;

  const handleRunWorkflow = async () => {
    setErrorMsg(null);
    if (!isLiveConnected) {
      setIsTriggering(true);
      triggerAgentPreviewRun();
      window.setTimeout(() => setIsTriggering(false), 1850);
      return;
    }

    const q = question.trim();
    if (q.length < 4) {
      setErrorMsg('Please enter a research question (at least 4 characters).');
      return;
    }

    setIsTriggering(true);
    try {
      const execResult = await runLiveAgentWorkflow({
        projectId: activeProjectId || undefined,
        datasetId: activeDatasetId || undefined,
        researchQuestion: q,
      });
      setLastExecution(execResult);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Workflow execution failed.';
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      setIsTriggering(false);
    }
  };

  const handleCreateReportFromRun = () => {
    if (!lastExecution) return;
    const proj = projects.find((p) => p.id === String(lastExecution.run.project_id)) ?? projects[0];
    const ds = datasets.find((d) => d.id === String(lastExecution.run.dataset_id));
    const sum = lastExecution.research_summary;
    const cit = lastExecution.citation_report;
    const execSummary = String(sum.executive_summary || 'Literature synthesis completed.');
    const limitations = Array.isArray(sum.limitations)
      ? sum.limitations.map(String).join(' ')
      : 'See citation validation caveats.';
    const refs = Array.isArray(sum.references) ? (sum.references as Array<Record<string, unknown>>) : [];

    const reportId = `rep-live-${lastExecution.run.id}`;
    addReport({
      id: reportId,
      title: `${proj?.name ?? 'Spatial Study'} · Evidence Synthesis Report`,
      projectId: proj?.id ?? String(lastExecution.run.project_id),
      projectName: proj?.name ?? 'Spatial Research Cohort',
      datasetName: ds?.name ?? 'Literature-Grounded Run',
      generatedAt: new Date().toISOString().slice(0, 10),
      status: 'Finalized',
      author: profile.fullName,
      wordCount: execSummary.split(/\s+/).length + 280,
      citationCount: refs.length,
      sections: [
        {
          id: 'obj',
          number: 1,
          title: 'Research Objective',
          content: String(sum.research_question || question),
        },
        {
          id: 'ds',
          number: 2,
          title: 'Dataset Description',
          content: ds
            ? `${ds.name} (${ds.format}, ${ds.sizeLabel}) · ${ds.summary}`
            : 'Executed against indexed peer-reviewed spatial biology literature without an attached spatial count table.',
        },
        {
          id: 'meth',
          number: 3,
          title: 'Methodology',
          content:
            'Automated multi-agent sequential pipeline retrieving peer-reviewed abstracts, verifying tissue/cell compatibility, checking statistical association boundaries, and auditing citation provenance.',
        },
        {
          id: 'ge',
          number: 4,
          title: 'Gene Expression Findings',
          content: ds?.analysis?.genes?.length
            ? ds.analysis.genes
                .slice(0, 4)
                .map((g) => `${g.symbol}: mean ${g.meanValue}, expressing ${g.expressingPct}% of spots.`)
                .join(' ')
            : 'No quantitative dataset expression table was attached to this workflow execution.',
        },
        {
          id: 'cp',
          number: 5,
          title: 'Cell Population Analysis',
          content: ds?.analysis?.clusters?.length
            ? ds.analysis.clusters
                .map((c) => `${c.name}: ${c.count} spots (${c.percentage}%)`)
                .join('; ')
            : 'Cell-type context evaluated from query metadata and retrieved literature tags.',
        },
        {
          id: 'sn',
          number: 6,
          title: 'Spatial Neighborhood Analysis',
          content:
            ds?.analysis?.coOccurrence?.length
              ? ds.analysis.coOccurrence.map((r) => `${r.pair} (${r.interaction}, score ${r.zScore})`).join('; ')
              : 'Spatial themes extracted from peer-reviewed literature neighborhood abstracts.',
        },
        {
          id: 'lit',
          number: 7,
          title: 'Literature Evidence Synthesis',
          content: execSummary,
          highlights: [
            { label: 'Supporting', value: String(sum.supporting_evidence_count ?? 0) },
            { label: 'Conflicting', value: String(sum.conflicting_evidence_count ?? 0) },
            { label: 'Indirect', value: String(sum.indirect_evidence_count ?? 0) },
            { label: 'Verified Refs', value: String(cit.verified_citations_count ?? refs.length) },
          ],
        },
        {
          id: 'val',
          number: 8,
          title: 'Evidence Validation',
          content: `Citation validity rate: ${Math.round(Number(cit.citation_validity_rate ?? 1) * 100)}%. Evidence coverage: ${Math.round(Number(cit.evidence_coverage ?? 0) * 100)}%. Rejected citations: ${cit.rejected_citations_count ?? 0}.`,
        },
        {
          id: 'lim',
          number: 9,
          title: 'Limitations',
          content: limitations,
        },
        {
          id: 'ref',
          number: 10,
          title: 'References',
          content:
            refs.length > 0
              ? refs
                  .map(
                    (r, i) =>
                      `[${i + 1}] ${r.title ?? 'Untitled'} (${r.journal ?? ''} ${r.publication_year ?? ''}) ${r.pmid ? `PMID:${r.pmid}` : r.doi ? `DOI:${r.doi}` : ''}`,
                  )
                  .join(' | ')
              : 'No verified external references retrieved in this pass.',
        },
      ],
    });
    navigate(`/reports?reportId=${encodeURIComponent(reportId)}`);
  };

  return (
    <div className="space-y-4 animate-page-in">
      <PageHeader
        title="AI Agents"
        description="Sequential spatial & literature intelligence workflow."
        badge={isLiveConnected ? 'Live Workflow' : 'Preview'}
        actions={
          <div className="flex items-center gap-2">
            {lastExecution && (
              <Button variant="secondary" size="sm" onClick={handleCreateReportFromRun}>
                <FileText className="h-3.5 w-3.5 text-[#0D9488]" />
                Generate Report
              </Button>
            )}
            <Button
              variant="accent"
              size="sm"
              disabled={isTriggering}
              onClick={() => void handleRunWorkflow()}
            >
              {isTriggering ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {isTriggering ? 'Running...' : 'Run Workflow'}
            </Button>
          </div>
        }
      />

      {/* Live Workflow Configuration Strip */}
      {isLiveConnected && (
        <Card className="p-3.5 space-y-2.5">
          <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
            {projects.length > 0 && (
              <FilterDropdown
                label="Project"
                value={activeProjectId}
                onChange={setSelectedProjectId}
                options={projects.map((p) => ({ label: p.name, value: p.id }))}
              />
            )}
            <FilterDropdown
              label="Dataset"
              value={activeDatasetId}
              onChange={setSelectedDatasetId}
              options={[
                { label: 'Literature Only (No dataset)', value: '' },
                ...datasets
                  .filter((d) => /^\d+$/.test(d.id))
                  .map((d) => ({ label: d.name, value: d.id })),
              ]}
            />
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Enter research question for the multi-agent pipeline..."
              className="flex-1 h-9"
            />
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs text-[#B91C1C]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {lastExecution && (
            <div className="overflow-hidden rounded-xl border border-[#DCE5EE] bg-white shadow-xs">
              <div className="h-[2.5px] w-full bg-gradient-to-r from-[#0E1F2F] via-[#0D9488] to-[#38BDF8]" />
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF2F6] bg-[#F8FAFC] px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-[12.5px] font-semibold text-[#0E1F2F]">
                    Synthesis Result
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EDF6F7] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0F766E] ring-1 ring-[#BFE0E4]/80 tabular-nums">
                    {String(lastExecution.citation_report?.verified_citations_count ?? 0)} Verified Citations ·{' '}
                    {Math.round(
                      Number(lastExecution.citation_report?.citation_validity_rate ?? 1) * 100,
                    )}
                    % valid
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setExpandSynthesis((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#EBF0F5] hover:text-[#0E1F2F] transition-colors cursor-pointer"
                  >
                    {expandSynthesis ? (
                      <>
                        Collapse <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        Expand <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                  <Button
                    variant="accent"
                    size="sm"
                    onClick={handleCreateReportFromRun}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Open Report
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div
                className={cn(
                  'relative px-4 py-3',
                  !expandSynthesis && 'max-h-[156px] overflow-hidden',
                )}
              >
                <StructuredAnswer
                  content={String(lastExecution.research_summary?.executive_summary ?? '')}
                  className="text-[12.5px] leading-[1.6] space-y-2.5"
                />
                {!expandSynthesis && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white via-white/80 to-transparent" />
                )}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Interactive Flow Canvas */}
      <AgentFlowCanvas
        agents={agents}
        selectedAgentId={selectedAgent.id}
        onSelectAgent={setSelectedAgentId}
        isRunning={isTriggering}
      />

      {/* Compact Summary Strip & Progress Bar */}
      <Card className="px-4 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-[#047857] font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              {completedCount} completed
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#0F766E] font-medium">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full bg-[#0D9488]',
                  runningCount > 0 && 'animate-subtle-pulse',
                )}
              />
              {runningCount} running
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#64748B] font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-[#94A3B8]" />
              {queuedCount} queued
            </span>
          </div>
          <span className="text-[#475569]">
            <strong className="text-[#0E1F2F]">{totalLatency.toFixed(2)}s</strong> · {completionPct}% done
          </span>
        </div>

        <div className="h-1 w-full rounded-full bg-[#EEF2F6] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#0D9488] transition-all duration-500"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </Card>

      {/* 6 Agent Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-stretch">
        {agents.map((agent) => (
          <AgentStatusCard
            key={agent.id}
            agent={agent}
            selected={agent.id === selectedAgent?.id}
            onSelect={(a) => setSelectedAgentId(a.id)}
          />
        ))}
      </div>

      {/* Compact Equal-Height Inspector Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <Card className="lg:col-span-4 p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-[#E6ECF2] pb-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EDF6F7] ring-1 ring-[#C7E3E6] text-[#0D9488]">
                <Bot className="h-3.5 w-3.5" strokeWidth={1.7} />
              </span>
              <h3 className="text-[13.5px] font-semibold text-[#0E1F2F] truncate">
                {selectedAgent.name}
              </h3>
            </div>
            <StatusBadge status={selectedAgent.status} />
          </div>

          <p className="text-[12px] leading-snug text-[#475569]">{selectedAgent.description}</p>

          <div className="flex flex-wrap gap-1.5">
            {selectedAgent.capabilities.map((cap) => (
              <Badge key={cap} variant="blue" className="rounded-md text-[10.5px]">
                {cap}
              </Badge>
            ))}
          </div>

          <div className="mt-auto rounded-lg bg-[#F6F8FB] border border-[#E6ECF2] px-3 py-2 flex items-center justify-between text-[11px]">
            <span className="text-[#64748B]">{selectedAgent.confidenceLabel}</span>
            <span className="font-medium text-[#0E1F2F] tabular-nums">
              {selectedAgent.lastExecution}
            </span>
          </div>
        </Card>

        <Card className="lg:col-span-3 p-3.5 flex flex-col">
          <div className="flex items-center gap-2 border-b border-[#E6ECF2] pb-2.5 mb-2.5">
            <Clock className="h-3.5 w-3.5 text-[#33638F]" strokeWidth={1.75} />
            <h3 className="text-[13.5px] font-semibold text-[#0E1F2F]">Timeline</h3>
          </div>
          <ol className="relative border-l border-[#E6ECF2] ml-2 space-y-2 flex-1">
            {agents.map((a) => (
              <li key={a.id} className="ml-3 relative flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'absolute -left-[17px] h-2 w-2 rounded-full border border-white',
                    a.status === 'Completed' && 'bg-[#10B981]',
                    a.status === 'Running' && 'bg-[#0D9488] animate-subtle-pulse',
                    (a.status === 'Queued' || a.status === 'Idle') && 'bg-[#CBD5E1]',
                  )}
                />
                <span className="text-[11.5px] font-medium text-[#0E1F2F] truncate">
                  {a.shortName}
                </span>
                <span className="text-[10px] text-[#64748B] tabular-nums shrink-0">
                  {a.lastExecution}
                </span>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="lg:col-span-5 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-[#E6ECF2] px-3.5 py-2">
            <div className="flex items-center gap-2">
              <Terminal className="h-3.5 w-3.5 text-[#0E1F2F]" strokeWidth={1.75} />
              <h3 className="text-[13.5px] font-semibold text-[#0E1F2F]">Logs</h3>
              <Badge variant="teal" className="rounded-full text-[10px]">
                {lastExecution ? 'Live Run' : isLiveConnected ? 'Ready' : 'Preview'}
              </Badge>
            </div>
            <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px]" onClick={clearAgentLogs}>
              <Trash2 className="h-3 w-3" />
              Clear
            </Button>
          </div>

          <div className="flex-1 bg-[#0E1F2F] px-3 py-2.5 font-mono text-[10.5px] leading-relaxed text-[#E6ECF2] min-h-[155px] max-h-[190px] overflow-y-auto space-y-1.5">
            {agentLogs.length === 0 ? (
              <p className="text-[#94A3B8] italic">
                Cleared. Click "Run Workflow" to inspect live execution logs.
              </p>
            ) : (
              agentLogs.map((log) => (
                <div key={log.id} className="flex items-start gap-2">
                  <span className="text-[#7E95AB] shrink-0">[{log.timestamp}]</span>
                  <span
                    className={cn(
                      'shrink-0 font-semibold',
                      log.level === 'SUCCESS' && 'text-[#34D399]',
                      log.level === 'INFO' && 'text-[#60A5FA]',
                      log.level === 'WARN' && 'text-[#FBBF24]',
                    )}
                  >
                    {log.level}
                  </span>
                  <span className="text-[#E6ECF2]">
                    <span className="text-[#99F6E4]">{log.agentName}:</span> {log.message}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-[#E6ECF2] bg-[#F6F8FB] px-3.5 py-1.5 text-[10.5px] text-[#64748B] flex items-center gap-1.5">
            <CheckCircle2 className="h-3 w-3 text-[#0D9488]" />
            {isLiveConnected ? 'Live workspace workflow trace.' : 'Simulated preview stream.'}
          </div>
        </Card>
      </div>
    </div>
  );
}
