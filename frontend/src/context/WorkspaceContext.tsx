import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import {
  initialProjects,
  initialDatasets,
  initialActivities,
  initialAgents,
  initialAgentLogs,
  initialReports,
  initialNotifications,
  mockUserProfile,
} from '@/data/mock';
import { useAuth } from '@/context/AuthContext';
import {
  apiClient,
  type ApiAgentRunExecutionData,
  mapApiDatasetToModel,
  mapApiProjectToModel,
  mapApiReportToModel,
  mapRawAnalysisToResult,
  mapRawInspectionToPreview,
} from '@/services/api';
import type {
  ResearchProject,
  SpatialDataset,
  DatasetAnalysisResult,
  DatasetPreview,
  DatasetStatus,
  ActivityEvent,
  AIAgent,
  AgentLogEntry,
  ResearchReport,
  ReportStatus,
  UserNotification,
  UserProfile,
  ProjectStatus,
} from '@/types';

interface WorkspaceContextValue {
  isLiveConnected: boolean;
  isLoadingData: boolean;
  syncError: string | null;
  projects: ResearchProject[];
  datasets: SpatialDataset[];
  activities: ActivityEvent[];
  agents: AIAgent[];
  agentLogs: AgentLogEntry[];
  reports: ResearchReport[];
  notifications: UserNotification[];
  profile: UserProfile;
  refreshWorkspace: () => Promise<void>;
  addProject: (
    project: Omit<ResearchProject, 'id' | 'createdAt' | 'updatedAt' | 'datasetCount' | 'analysisCount'>,
  ) => Promise<ResearchProject>;
  updateProject: (
    id: string,
    partial: Partial<Pick<ResearchProject, 'name' | 'description' | 'objective' | 'tissueType' | 'organism' | 'diseaseContext' | 'status'>>,
  ) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  addDataset: (dataset: SpatialDataset) => void;
  uploadDatasetFile: (
    params: { file: File; projectId?: string; tissueType?: string; organism?: string },
    onProgress?: (pct: number) => void,
  ) => Promise<SpatialDataset>;
  updateDatasetState: (
    datasetId: string,
    patch: {
      analysis?: DatasetAnalysisResult;
      preview?: DatasetPreview;
      spotsCount?: number;
      genesCount?: number;
      status?: DatasetStatus;
      summary?: string;
    },
  ) => void;
  removeDataset: (id: string) => Promise<void>;
  markAllNotificationsRead: () => void;
  triggerAgentPreviewRun: () => void;
  runLiveAgentWorkflow: (params: {
    projectId?: string;
    datasetId?: string;
    researchQuestion: string;
  }) => Promise<ApiAgentRunExecutionData>;
  addReport: (report: ResearchReport) => Promise<ResearchReport>;
  compileReportFromWorkspace: (params: {
    projectId: string;
    datasetId?: string;
    agentRunId?: number | null;
    queryId?: number | null;
    researchQuestion?: string;
    reportTitle?: string;
    status?: ReportStatus;
  }) => Promise<ResearchReport>;
  updateReportStatus: (id: string, status: ReportStatus) => Promise<void>;
  deleteReport: (id: string) => Promise<void>;
  clearAgentLogs: () => void;
  updateProfile: (partial: Partial<UserProfile>) => Promise<void>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

function computeInitials(name: string): string {
  const parts = name.replace(/^Dr\.\s*/i, '').trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'SB';
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user, updateCurrentUser } = useAuth();

  const [projects, setProjects] = useState<ResearchProject[]>(initialProjects);
  const [datasets, setDatasets] = useState<SpatialDataset[]>(initialDatasets);
  const [activities, setActivities] = useState<ActivityEvent[]>(initialActivities);
  const [agents, setAgents] = useState<AIAgent[]>(initialAgents);
  const [agentLogs, setAgentLogs] = useState<AgentLogEntry[]>(initialAgentLogs);
  const [reports, setReports] = useState<ResearchReport[]>(initialReports);
  const [notifications, setNotifications] = useState<UserNotification[]>(initialNotifications);
  const [profile, setProfile] = useState<UserProfile>(mockUserProfile);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!isAuthenticated || !user) {
      setProjects(initialProjects);
      setDatasets(initialDatasets);
      setReports(initialReports);
      setProfile(mockUserProfile);
      setSyncError(null);
      return;
    }

    setIsLoadingData(true);
    setSyncError(null);
    try {
      const [projRes, dsRes, repRes] = await Promise.all([
        apiClient.listProjects(),
        apiClient.listDatasets(),
        apiClient.listReports().catch(() => []),
      ]);

      const mappedProjects = projRes.items.map((p) =>
        mapApiProjectToModel(p, dsRes.items, user.full_name),
      );
      const mappedDatasets = dsRes.items.map((d) =>
        mapApiDatasetToModel(d, projRes.items),
      );
      const mappedReports = repRes.map(mapApiReportToModel);

      setProjects(mappedProjects);
      setDatasets(mappedDatasets);
      setReports(mappedReports);
      setProfile((prev) => ({
        ...prev,
        fullName: user.full_name,
        email: user.email,
        initials: computeInitials(user.full_name),
        joinedDate: user.created_at.slice(0, 10),
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sync workspace.';
      setSyncError(message);
    } finally {
      setIsLoadingData(false);
    }
  }, [isAuthenticated, user]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const addProject: WorkspaceContextValue['addProject'] = useCallback(
    async (input) => {
      if (isAuthenticated && user) {
        const created = await apiClient.createProject({
          project_name: input.name,
          description: input.description,
          research_objective: input.objective,
          tissue_type: input.tissueType,
          organism: input.organism,
          research_context: input.diseaseContext,
          status: input.status as ProjectStatus,
        });
        const mapped = mapApiProjectToModel(created, [], user.full_name);
        setProjects((prev) => [mapped, ...prev]);
        setActivities((prev) => [
          {
            id: `act-${Date.now()}`,
            type: 'project',
            title: 'Research project saved',
            description: `${mapped.name} · ${mapped.tissueType}`,
            timestamp: 'Just now',
          },
          ...prev,
        ]);
        showToast(`Project "${mapped.name}" saved.`);
        return mapped;
      }

      const today = new Date().toISOString().slice(0, 10);
      const newProject: ResearchProject = {
        ...input,
        id: `proj-${Date.now()}`,
        datasetCount: 0,
        analysisCount: 0,
        createdAt: today,
        updatedAt: today,
      };
      setProjects((prev) => [newProject, ...prev]);
      setActivities((prev) => [
        {
          id: `act-${Date.now()}`,
          type: 'project',
          title: 'Research project created',
          description: `${newProject.name} · ${newProject.tissueType}`,
          timestamp: 'Just now',
        },
        ...prev,
      ]);
      showToast(`Project "${newProject.name}" created in preview workspace.`);
      return newProject;
    },
    [isAuthenticated, user, showToast],
  );

  const updateProject: WorkspaceContextValue['updateProject'] = useCallback(
    async (id, partial) => {
      if (isAuthenticated && user) {
        const updated = await apiClient.updateProject(id, {
          project_name: partial.name,
          description: partial.description,
          research_objective: partial.objective,
          tissue_type: partial.tissueType,
          organism: partial.organism,
          research_context: partial.diseaseContext,
          status: partial.status,
        });
        setProjects((prev) =>
          prev.map((p) =>
            p.id === id
              ? {
                  ...p,
                  name: updated.project_name,
                  description: updated.description,
                  objective: updated.research_objective,
                  tissueType: updated.tissue_type,
                  organism: updated.organism,
                  diseaseContext: updated.research_context,
                  status: updated.status,
                  updatedAt: updated.updated_at.slice(0, 10),
                }
              : p,
          ),
        );
        showToast('Project updated.');
        return;
      }

      const today = new Date().toISOString().slice(0, 10);
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...partial, updatedAt: today } : p)),
      );
      showToast('Project updated in preview.');
    },
    [isAuthenticated, user, showToast],
  );

  const deleteProject: WorkspaceContextValue['deleteProject'] = useCallback(
    async (id) => {
      if (isAuthenticated) {
        await apiClient.deleteProject(id);
      }
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setDatasets((prev) => prev.filter((d) => d.projectId !== id));
      showToast('Project removed.');
    },
    [isAuthenticated, showToast],
  );

  const addDataset = useCallback(
    (dataset: SpatialDataset) => {
      setDatasets((prev) => [dataset, ...prev]);
      setActivities((prev) => [
        {
          id: `act-${Date.now()}`,
          type: 'dataset',
          title: 'Dataset validated locally',
          description: `${dataset.name} · ${dataset.sizeLabel}`,
          timestamp: 'Just now',
        },
        ...prev,
      ]);
      showToast(`"${dataset.name}" added to preview library.`);
    },
    [showToast],
  );

  const uploadDatasetFile: WorkspaceContextValue['uploadDatasetFile'] = useCallback(
    async (params, onProgress) => {
      let targetProjectId = params.projectId;
      let targetProject = projects.find((p) => p.id === targetProjectId);

      // Automatically provision a workspace project if the user has none yet
      if (!targetProjectId) {
        const createdProj = await addProject({
          name: 'Default Spatial Workspace',
          description: 'Auto-created workspace cohort for uploaded spatial files.',
          objective: 'Explore cellular neighborhoods and tissue microenvironments.',
          tissueType: params.tissueType || 'Human Tissue',
          organism: params.organism || 'Homo sapiens',
          diseaseContext: 'Spatial Research',
          status: 'Active',
          leadInvestigator: profile.fullName,
          tags: ['Spatial'],
        });
        targetProjectId = createdProj.id;
        targetProject = createdProj;
      }

      const res = await apiClient.uploadDatasetWithProgress(
        {
          file: params.file,
          projectId: targetProjectId,
          tissueType: params.tissueType || targetProject?.tissueType || '',
          organism: params.organism || targetProject?.organism || 'Homo sapiens',
        },
        onProgress,
      );

      let analysis: DatasetAnalysisResult | undefined;
      try {
        const analyzed = await apiClient.analyzeDataset(res.dataset.id);
        analysis = mapRawAnalysisToResult(analyzed.analysis);
      } catch {
        analysis = undefined;
      }

      await refreshWorkspace();
      const mapped = mapApiDatasetToModel(res.dataset);
      const preview = mapRawInspectionToPreview(true, res.inspection);
      const enriched: SpatialDataset = {
        ...mapped,
        projectName: targetProject?.name ?? mapped.projectName,
        status: analysis?.processed ? 'Processed' : mapped.status,
        spotsCount:
          analysis?.analyzedRows || preview.totalRows || preview.dimensions?.rows || mapped.spotsCount,
        genesCount:
          analysis?.analyzedGenesCount ||
          preview.columns?.length ||
          preview.dimensions?.columns ||
          mapped.genesCount,
        summary: analysis?.summaryNote || preview.summaryNote || mapped.summary,
        preview,
        analysis,
      };
      setDatasets((prev) =>
        prev.map((d) => (d.id === enriched.id ? enriched : d)),
      );
      setActivities((prev) => [
        {
          id: `act-${Date.now()}`,
          type: 'dataset',
          title: 'Dataset uploaded and processed',
          description: `${res.dataset.dataset_name} · ${enriched.summary}`,
          timestamp: 'Just now',
        },
        ...prev,
      ]);
      showToast(`"${res.dataset.dataset_name}" uploaded and processed.`);
      return enriched;
    },
    [projects, addProject, profile.fullName, refreshWorkspace, showToast],
  );

  const updateDatasetState: WorkspaceContextValue['updateDatasetState'] = useCallback(
    (datasetId, patch) => {
      setDatasets((prev) =>
        prev.map((d) => (d.id === datasetId ? { ...d, ...patch } : d)),
      );
    },
    [],
  );

  const removeDataset = useCallback(
    async (id: string) => {
      if (isAuthenticated) {
        await apiClient.deleteDataset(id);
        await refreshWorkspace();
      } else {
        setDatasets((prev) => prev.filter((d) => d.id !== id));
      }
      showToast('Dataset removed.');
    },
    [isAuthenticated, refreshWorkspace, showToast],
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const triggerAgentPreviewRun = useCallback(() => {
    const now = new Date().toISOString().slice(11, 19);
    setAgents((prev) =>
      prev.map((a, idx) =>
        idx === 4
          ? { ...a, status: 'Running', currentTask: 'Reranking sample citations...', lastExecution: `${now} UTC` }
          : idx === 5
            ? { ...a, status: 'Queued', currentTask: 'Awaiting literature preview bundle' }
            : { ...a, status: 'Completed', lastExecution: `${now} UTC` },
      ),
    );
    setAgentLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        timestamp: now,
        agentName: 'Workflow Preview',
        level: 'INFO',
        message: 'Simulated preview sequence started.',
      },
      ...prev,
    ]);
    showToast('Preview workflow sequence refreshed.');

    window.setTimeout(() => {
      const doneTime = new Date().toISOString().slice(11, 19);
      setAgents((prev) =>
        prev.map((a) => ({
          ...a,
          status: 'Completed',
          lastExecution: `${doneTime} UTC`,
          currentTask:
            a.order === 5
              ? 'Sample evidence ranked'
              : a.order === 6
                ? 'Citation check done'
                : a.currentTask,
        })),
      );
      setAgentLogs((prev) => [
        {
          id: `log-${Date.now() + 1}`,
          timestamp: doneTime,
          agentName: 'Validation',
          level: 'SUCCESS',
          message: 'Preview workflow finished.',
        },
        ...prev,
      ]);
    }, 1800);
  }, [showToast]);

  const clearAgentLogs = useCallback(() => {
    setAgentLogs([]);
  }, []);

  const addReport: WorkspaceContextValue['addReport'] = useCallback(
    async (report) => {
      let storedReport = report;
      if (isAuthenticated && /^\d+$/.test(report.projectId)) {
        try {
          const saved = await apiClient.createReport({
            project_id: Number(report.projectId),
            report_title: report.title,
            report_status: report.status,
            dataset_name: report.datasetName,
            author: report.author,
            word_count: report.wordCount,
            citation_count: report.citationCount,
            sections: report.sections,
          });
          storedReport = mapApiReportToModel(saved);
        } catch {
          // Keep optimistic in-memory report if persistence fails transiently
        }
      }
      setReports((prev) => [storedReport, ...prev.filter((r) => r.id !== storedReport.id)]);
      setActivities((prev) => [
        {
          id: `act-${Date.now()}`,
          type: 'report',
          title: 'Research report saved',
          description: `${storedReport.title} · ${storedReport.citationCount} verified citations`,
          timestamp: 'Just now',
        },
        ...prev,
      ]);
      showToast(`Report "${storedReport.title}" ready.`);
      return storedReport;
    },
    [isAuthenticated, showToast],
  );

  const compileReportFromWorkspace: WorkspaceContextValue['compileReportFromWorkspace'] =
    useCallback(
      async ({
        projectId,
        datasetId,
        agentRunId,
        queryId,
        researchQuestion,
        reportTitle,
        status = 'Finalized',
      }) => {
        const targetProject = projects.find((p) => p.id === projectId) ?? projects[0];
        const targetDataset = datasetId
          ? datasets.find((d) => d.id === datasetId)
          : undefined;

        if (isAuthenticated && targetProject && /^\d+$/.test(targetProject.id)) {
          const compiled = await apiClient.compileReport({
            project_id: Number(targetProject.id),
            dataset_id:
              targetDataset && /^\d+$/.test(targetDataset.id)
                ? Number(targetDataset.id)
                : null,
            agent_run_id: agentRunId ?? null,
            query_id: queryId ?? null,
            research_question: researchQuestion ?? '',
            report_title: reportTitle,
            report_status: status,
          });
          const mapped = mapApiReportToModel(compiled);
          setReports((prev) => [mapped, ...prev.filter((r) => r.id !== mapped.id)]);
          setActivities((prev) => [
            {
              id: `act-${Date.now()}`,
              type: 'report',
              title: 'Research report compiled',
              description: `${mapped.title} · ${mapped.citationCount} verified citations`,
              timestamp: 'Just now',
            },
            ...prev,
          ]);
          showToast(`Compiled "${mapped.title}".`);
          return mapped;
        }

        const qText =
          researchQuestion?.trim() ||
          targetProject?.objective ||
          'Evaluate cellular neighborhoods and tissue microenvironment patterns.';
        const localReport: ResearchReport = {
          id: `rep-${Date.now()}`,
          title: reportTitle?.trim() || `${targetProject?.name ?? 'Spatial Cohort'} · Report`,
          projectId: targetProject?.id ?? 'proj-1',
          projectName: targetProject?.name ?? 'Spatial Workspace',
          datasetName: targetDataset?.name ?? 'Literature-Grounded Synthesis',
          generatedAt: new Date().toISOString().slice(0, 10),
          status,
          author: profile.fullName,
          wordCount: 310,
          citationCount: 0,
          sections: [
            { id: 'obj', number: 1, title: 'Research Objective', content: qText },
            {
              id: 'ds',
              number: 2,
              title: 'Dataset Description',
              content: targetDataset
                ? `${targetDataset.name} (${targetDataset.format}, ${targetDataset.sizeLabel}) · ${targetDataset.tissueType}, ${targetDataset.organism}.`
                : 'Synthesized from workspace metadata.',
            },
            {
              id: 'meth',
              number: 3,
              title: 'Methodology',
              content:
                'Structured spatial profiling combined with peer-reviewed literature retrieval and provenance validation.',
            },
            {
              id: 'ge',
              number: 4,
              title: 'Gene Expression Findings',
              content: targetDataset?.analysis?.genes?.length
                ? targetDataset.analysis.genes
                    .slice(0, 5)
                    .map((g) => `${g.symbol}: mean ${g.meanValue}, ${g.expressingPct}% positive`)
                    .join('; ')
                : 'No matrix summary computed for this dataset yet.',
            },
            {
              id: 'cp',
              number: 5,
              title: 'Cell Population Analysis',
              content: targetDataset?.analysis?.clusters?.length
                ? targetDataset.analysis.clusters
                    .map((c) => `${c.name}: ${c.count} (${c.percentage}%)`)
                    .join('; ')
                : 'Evaluated from available cell annotations.',
            },
            {
              id: 'sn',
              number: 6,
              title: 'Spatial Neighborhood Analysis',
              content: targetDataset?.analysis?.coOccurrence?.length
                ? targetDataset.analysis.coOccurrence
                    .map((co) => `${co.pair} (${co.interaction}, ${co.zScore})`)
                    .join('; ')
                : 'Spatial relationships derived from indexed literature.',
            },
            {
              id: 'lit',
              number: 7,
              title: 'Literature Evidence',
              content: 'Compiled from workspace preview state.',
            },
            {
              id: 'val',
              number: 8,
              title: 'Evidence Validation',
              content: 'Preview provenance check completed.',
            },
            {
              id: 'lim',
              number: 9,
              title: 'Limitations',
              content: 'Preview synthesis — connect workspace session for full literature citations.',
            },
            {
              id: 'ref',
              number: 10,
              title: 'References',
              content: 'No external references linked in preview mode.',
            },
          ],
        };
        setReports((prev) => [localReport, ...prev]);
        showToast(`Compiled "${localReport.title}".`);
        return localReport;
      },
      [isAuthenticated, projects, datasets, profile.fullName, showToast],
    );

  const updateReportStatus: WorkspaceContextValue['updateReportStatus'] = useCallback(
    async (id, status) => {
      if (isAuthenticated && /^\d+$/.test(id)) {
        const updated = await apiClient.updateReportStatus(id, status);
        const mapped = mapApiReportToModel(updated);
        setReports((prev) => prev.map((r) => (r.id === id ? mapped : r)));
        showToast(`Status updated to ${status}.`);
        return;
      }
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
      showToast(`Status updated to ${status}.`);
    },
    [isAuthenticated, showToast],
  );

  const deleteReport: WorkspaceContextValue['deleteReport'] = useCallback(
    async (id) => {
      if (isAuthenticated && /^\d+$/.test(id)) {
        await apiClient.deleteReport(id);
      }
      setReports((prev) => prev.filter((r) => r.id !== id));
      showToast('Report removed.');
    },
    [isAuthenticated, showToast],
  );

  const runLiveAgentWorkflow: WorkspaceContextValue['runLiveAgentWorkflow'] = useCallback(
    async ({ projectId, datasetId, researchQuestion }) => {
      let targetProject = projects.find((p) => p.id === projectId) ?? projects[0];
      if (!targetProject) {
        targetProject = await addProject({
          name: 'Default Spatial Workspace',
          description: 'Auto-created workspace cohort for multi-agent research.',
          objective: researchQuestion,
          tissueType: 'Human Tissue',
          organism: 'Homo sapiens',
          diseaseContext: 'Spatial Microenvironment',
          status: 'Active',
          leadInvestigator: profile.fullName,
          tags: ['Spatial'],
        });
      }

      const targetDataset = datasetId
        ? datasets.find((d) => d.id === datasetId)
        : undefined;
      const numericDatasetId =
        targetDataset && /^\d+$/.test(targetDataset.id)
          ? Number(targetDataset.id)
          : null;

      setAgents((prev) =>
        prev.map((a) => ({
          ...a,
          status: 'Running',
          currentTask: `Executing on "${targetProject.name}"...`,
        })),
      );

      try {
        const result = await apiClient.runAgentsWorkflow({
          project_id: Number(targetProject.id),
          research_question: researchQuestion,
          dataset_id: numericDatasetId,
          research_context: {
            tissue_type: targetDataset?.tissueType || targetProject.tissueType,
            organism: targetDataset?.organism || targetProject.organism,
            disease_context: targetProject.diseaseContext,
            cell_types: targetDataset?.preview?.detectedCellTypes ?? [],
          },
          max_publications: 6,
        });

        const nowLabel = new Date().toISOString().slice(11, 19);
        const outputs = await apiClient
          .getAgentRunOutputs(result.run.id)
          .catch(() => []);

        setAgents((prev) =>
          prev.map((agent) => {
            const matched = outputs.find((o) =>
              o.agent_name.toLowerCase().includes(agent.shortName.toLowerCase()),
            );
            const execStatus =
              matched?.execution_status === 'Skipped'
                ? 'Queued'
                : result.run.status === 'Completed'
                  ? 'Completed'
                  : 'Idle';
            let summaryText = agent.outputSummary;
            if (matched) {
              try {
                const parsed = JSON.parse(matched.output_json) as Record<string, unknown>;
                summaryText =
                  String(
                    parsed.executive_summary ||
                      parsed.computational_status_message ||
                      parsed.status_note ||
                      matched.output_json.slice(0, 140),
                  );
              } catch {
                summaryText = matched.output_json.slice(0, 140);
              }
            }
            return {
              ...agent,
              status: execStatus,
              lastExecution: `${nowLabel} UTC`,
              currentTask:
                execStatus === 'Completed'
                  ? 'Completed from live literature & RAG'
                  : 'Skipped (no matching evidence)',
              outputSummary: summaryText,
            };
          }),
        );

        const logEntries: AgentLogEntry[] = (result.execution_logs || []).map((msg, idx) => ({
          id: `live-log-${Date.now()}-${idx}`,
          timestamp: nowLabel,
          agentName: 'Workflow',
          level: msg.toLowerCase().includes('skip') || msg.toLowerCase().includes('warn') ? 'WARN' : 'SUCCESS',
          message: msg,
        }));
        setAgentLogs((prev) => [...logEntries.reverse(), ...prev].slice(0, 50));

        setActivities((prev) => [
          {
            id: `act-${Date.now()}`,
            type: 'agent',
            title: 'Multi-agent workflow completed',
            description: `${targetProject.name} · ${(result.citation_report?.verified_citations_count as number) ?? 0} verified citations`,
            timestamp: 'Just now',
          },
          ...prev,
        ]);
        showToast('Multi-agent RAG workflow completed.');
        return result;
      } catch (err) {
        setAgents((prev) => prev.map((a) => ({ ...a, status: 'Idle' })));
        throw err;
      }
    },
    [projects, datasets, addProject, profile.fullName, showToast],
  );

  const updateProfile = useCallback(
    async (partial: Partial<UserProfile>) => {
      if (isAuthenticated && partial.fullName) {
        const updatedUser = await apiClient.updateMe({ full_name: partial.fullName });
        updateCurrentUser(updatedUser);
        setProfile((prev) => ({
          ...prev,
          ...partial,
          fullName: updatedUser.full_name,
          initials: computeInitials(updatedUser.full_name),
        }));
        showToast('Profile saved.');
        return;
      }

      setProfile((prev) => ({ ...prev, ...partial }));
      showToast('Profile updated in preview.');
    },
    [isAuthenticated, updateCurrentUser, showToast],
  );

  return (
    <WorkspaceContext.Provider
      value={{
        isLiveConnected: isAuthenticated,
        isLoadingData,
        syncError,
        projects,
        datasets,
        activities,
        agents,
        agentLogs,
        reports,
        notifications,
        profile,
        refreshWorkspace,
        addProject,
        updateProject,
        deleteProject,
        addDataset,
        uploadDatasetFile,
        updateDatasetState,
        removeDataset,
        markAllNotificationsRead,
        triggerAgentPreviewRun,
        runLiveAgentWorkflow,
        addReport,
        compileReportFromWorkspace,
        updateReportStatus,
        deleteReport,
        clearAgentLogs,
        updateProfile,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
