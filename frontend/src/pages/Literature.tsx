import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileDown,
  FileText,
  FlaskConical,
  Globe,
  Loader2,
  MessageSquarePlus,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sparkles,
  X,
  Zap,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { StructuredAnswer } from '@/components/literature/StructuredAnswer';
import { PublicationCard } from '@/components/literature/PublicationCard';
import { FilterDropdown } from '@/components/common/FilterDropdown';
import { ReasoningText } from '@/components/ui/reasoning-text';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useWorkspace } from '@/context/WorkspaceContext';
import { samplePublications, sampleResearchQuestions } from '@/data/mock';
import { apiClient, mapApiPublicationToModel } from '@/services/api';
import { downloadCsv, downloadJson } from '@/utils/exporters';
import { cn, formatDate } from '@/lib/utils';
import type { Publication } from '@/types';

type SourceFilter = 'all' | 'PubMed' | 'Europe PMC' | 'open_access';

interface EvidenceSourceItem {
  num: number;
  publicationId: number;
  title: string;
  journal: string;
  year: number | null;
  pmid: string | null;
  doi: string | null;
  sourceUrl: string | null;
  excerpt: string;
  relevancePct: number;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  queryId?: number;
  usedSynthesisModel?: boolean;
  usedCacheFallback?: boolean;
  warnings?: string[];
  sources?: EvidenceSourceItem[];
  timestamp: string;
}

interface HistoryThreadItem {
  id: string;
  queryId?: number;
  title: string;
  subtitle: string;
  linkedCitations: number;
}

const STARTER_PROMPTS = [
  {
    title: 'TLS & CD8+ T cell niches',
    prompt: 'How do CXCL13+ CD8+ T cells and tertiary lymphoid structures shape tumor microenvironment response?',
  },
  {
    title: 'CAF stromal exclusion',
    prompt: 'What is the role of COL1A1+ cancer-associated fibroblasts in immune exclusion?',
  },
  {
    title: 'Macrophage remodeling',
    prompt: 'How do SPP1+ macrophages interact with stromal niches and checkpoint blockade outcomes?',
  },
];

function AssistantMark({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const isLg = size === 'lg';
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center text-[#0E1F2F]',
        isLg ? 'h-12 w-12 rounded-2xl bg-[#F1F5F9]' : 'h-7 w-7 mt-0.5',
      )}
    >
      <FlaskConical
        className={isLg ? 'h-6 w-6' : 'h-[18px] w-[18px]'}
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </span>
  );
}

export default function Literature() {
  const navigate = useNavigate();
  const {
    isLiveConnected,
    projects,
    datasets,
    compileReportFromWorkspace,
    showToast,
  } = useWorkspace();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [historyOpen, setHistoryOpen] = useState(true);
  const [libraryOpen, setLibraryOpen] = useState(false);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id ?? '');
  const [inputText, setInputText] = useState('');
  const [usePubMed, setUsePubMed] = useState(true);
  const [useEuropePmc, setUseEuropePmc] = useState(true);
  const [cachedOnly, setCachedOnly] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [expandedSourcesMsgId, setExpandedSourcesMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [compilingMsgId, setCompilingMsgId] = useState<string | null>(null);
  const [highlightedSourceKey, setHighlightedSourceKey] = useState<string | null>(null);

  const [historyItems, setHistoryItems] = useState<HistoryThreadItem[]>([]);
  const [publications, setPublications] = useState<Publication[]>(samplePublications);
  const [openAccessMap, setOpenAccessMap] = useState<Record<string, boolean>>({});
  const [totalCached, setTotalCached] = useState<number>(samplePublications.length);
  const [librarySearch, setLibrarySearch] = useState('');
  const deferredLibrarySearch = useDeferredValue(librarySearch);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  const [sending, setSending] = useState(false);
  const [searchingLib, setSearchingLib] = useState(false);
  const [inspectPub, setInspectPub] = useState<Publication | null>(null);

  useEffect(() => {
    if (!selectedProjectId && projects[0]?.id) {
      setSelectedProjectId(projects[0].id);
    }
  }, [selectedProjectId, projects]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null,
    [projects, selectedProjectId],
  );

  // Scroll cleanly to newest message when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [inputText]);

  const loadWorkspaceData = useCallback(async () => {
    if (!isLiveConnected) {
      setPublications(samplePublications);
      setTotalCached(samplePublications.length);
      setHistoryItems(
        sampleResearchQuestions.map((q) => ({
          id: q.id,
          title: q.question,
          subtitle: `${q.linkedCitations} refs`,
          linkedCitations: q.linkedCitations,
        })),
      );
      return;
    }

    try {
      const [litRes, queryRes] = await Promise.all([
        apiClient.listLiterature(undefined, 60),
        apiClient.listResearchQueries(undefined, 30).catch(() => []),
      ]);
      const oa: Record<string, boolean> = {};
      const mapped = litRes.items.map((p) => {
        oa[String(p.id)] = Boolean(p.is_open_access);
        return mapApiPublicationToModel(p);
      });
      setOpenAccessMap(oa);
      setPublications(mapped);
      setTotalCached(litRes.total);
      setHistoryItems(
        queryRes.map((q) => ({
          id: `rq-${q.query_id}`,
          queryId: q.query_id,
          title: q.question,
          subtitle: `${q.project_name} · ${formatDate(q.created_at.slice(0, 10))}`,
          linkedCitations: q.linked_citations,
        })),
      );
    } catch {
      // Non-blocking initial load
    }
  }, [isLiveConnected]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const handleNewChat = () => {
    setMessages([]);
    setActiveThreadId(null);
    setExpandedSourcesMsgId(null);
    setInputText('');
    textareaRef.current?.focus();
  };

  const handleSendMessage = useCallback(
    async (overridePrompt?: string) => {
      const prompt = (overridePrompt ?? inputText).trim();
      if (prompt.length < 3 || sending) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: prompt,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInputText('');
      setSending(true);

      if (!isLiveConnected) {
        const lower = prompt.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
        const matches = samplePublications.filter((p) =>
          lower.some(
            (w) => p.title.toLowerCase().includes(w) || p.abstract.toLowerCase().includes(w),
          ),
        );
        const chosen = matches.length > 0 ? matches : samplePublications.slice(0, 2);
        const sources: EvidenceSourceItem[] = chosen.map((p, idx) => ({
          num: idx + 1,
          publicationId: idx + 1,
          title: p.title,
          journal: p.journal,
          year: p.year,
          pmid: null,
          doi: p.doiLabel,
          sourceUrl: p.sourceUrl,
          excerpt: p.abstract,
          relevancePct: p.relevanceScore,
        }));

        const reply: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: [
            '### Key Findings (Preview Mode)',
            ...chosen.map(
              (p, idx) =>
                `${idx + 1}. **${p.title}** — ${p.keyFinding} [Source ${idx + 1}]`,
            ),
            '',
            '*Sign in to query live PubMed and Europe PMC peer-reviewed literature.*',
          ].join('\n'),
          usedSynthesisModel: false,
          sources,
          warnings: ['Preview workspace active — showing sample literature records.'],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setMessages((prev) => [...prev, reply]);
        setExpandedSourcesMsgId(reply.id);
        setSending(false);
        return;
      }

      const projId = Number(activeProject?.id);
      if (!Number.isFinite(projId) || projId < 1) {
        showToast('Select or create a research project first.');
        setSending(false);
        return;
      }

      const projectDataset = datasets.find((d) => d.projectId === activeProject?.id);
      try {
        const res = await apiClient.runRagQuery({
          project_id: projId,
          research_question: prompt,
          tissue_type: activeProject?.tissueType ?? '',
          organism: activeProject?.organism ?? '',
          disease_context: activeProject?.diseaseContext ?? '',
          cell_types: projectDataset?.preview?.detectedCellTypes ?? [],
          maximum_publications: 8,
          fetch_external: !cachedOnly,
        });

        const scoreMap = res.relevance_scores || {};
        if (res.retrieved_publications.length > 0) {
          const newlyMapped = res.retrieved_publications.map((p) =>
            mapApiPublicationToModel(p, scoreMap[p.id]),
          );
          setPublications((prev) => {
            const seen = new Set(newlyMapped.map((m) => m.id));
            return [...newlyMapped, ...prev.filter((item) => !seen.has(item.id))];
          });
          setOpenAccessMap((prev) => {
            const next = { ...prev };
            for (const p of res.retrieved_publications) {
              next[String(p.id)] = Boolean(p.is_open_access);
            }
            return next;
          });
          setTotalCached((prev) => Math.max(prev, newlyMapped.length));
        }

        const refByPubId = new Map<number, Record<string, unknown>>();
        for (const r of res.source_references || []) {
          refByPubId.set(Number(r.publication_id ?? 0), r);
        }

        const sources: EvidenceSourceItem[] = res.evidence_chunks.map((c, idx) => {
          const refMeta = refByPubId.get(c.publication_id);
          return {
            num: idx + 1,
            publicationId: c.publication_id,
            title: c.title,
            journal: String(refMeta?.journal ?? 'Indexed Literature'),
            year: refMeta?.publication_year ? Number(refMeta.publication_year) : null,
            pmid: c.pmid,
            doi: c.doi,
            sourceUrl: c.source_url,
            excerpt: c.chunk_text,
            relevancePct: Math.min(99, Math.max(10, Math.round(c.relevance_score * 100))),
          };
        });

        const assistantMsg: ChatMessage = {
          id: `a-${res.query_id}-${Date.now()}`,
          role: 'assistant',
          content: res.grounded_summary,
          queryId: res.query_id,
          usedSynthesisModel: res.used_llm,
          usedCacheFallback: res.used_cache_fallback,
          warnings: res.warnings || [],
          sources,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };

        setMessages((prev) => [...prev, assistantMsg]);
        setActiveThreadId(`rq-${res.query_id}`);
        setHistoryItems((prev) => [
          {
            id: `rq-${res.query_id}`,
            queryId: res.query_id,
            title: prompt,
            subtitle: `${activeProject?.name ?? 'Workspace'} · Today`,
            linkedCitations: new Set(sources.map((s) => s.publicationId)).size,
          },
          ...prev.filter((item) => item.queryId !== res.query_id),
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            content:
              err instanceof Error
                ? `Unable to retrieve literature right now: ${err.message}`
                : 'Unable to complete the request.',
            warnings: ['Please verify the local service connection and try again.'],
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [inputText, sending, isLiveConnected, activeProject, datasets, cachedOnly, showToast],
  );

  const handleLoadHistoryItem = useCallback(
    async (item: HistoryThreadItem) => {
      setActiveThreadId(item.id);
      if (!isLiveConnected || !item.queryId) {
        setMessages([]);
        await handleSendMessage(item.title);
        return;
      }

      setSending(true);
      setMessages([
        {
          id: `u-hist-${item.queryId}`,
          role: 'user',
          content: item.title,
          timestamp: '',
        },
      ]);

      try {
        const [sumRes, refRes] = await Promise.all([
          apiClient.getResearchSummary(item.queryId),
          apiClient.getResearchReferences(item.queryId),
        ]);
        const sumObj = sumRes.summary || {};
        const text = String(
          sumObj.executive_summary || 'Loaded persisted research evidence summary.',
        ).trim();

        const sources: EvidenceSourceItem[] = refRes.map((p, idx) => ({
          num: idx + 1,
          publicationId: p.id,
          title: p.title,
          journal: p.journal || p.source,
          year: p.publication_year,
          pmid: p.pmid,
          doi: p.doi,
          sourceUrl: p.source_url,
          excerpt: p.abstract || p.title,
          relevancePct: 86,
        }));

        const loadedReply: ChatMessage = {
          id: `a-hist-${item.queryId}`,
          role: 'assistant',
          content: text,
          queryId: item.queryId,
          usedSynthesisModel: sumRes.status === 'Completed',
          sources,
          timestamp: 'Saved',
        };
        setMessages((prev) => [...prev, loadedReply]);
        setExpandedSourcesMsgId(loadedReply.id);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to load saved conversation.');
      } finally {
        setSending(false);
      }
    },
    [isLiveConnected, handleSendMessage, showToast],
  );

  const handleJumpToSource = useCallback((msgId: string, sourceNum: number) => {
    setExpandedSourcesMsgId(msgId);
    const key = `${msgId}-${sourceNum}`;
    setHighlightedSourceKey(key);
    window.setTimeout(() => {
      const el = document.getElementById(`src-card-${key}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    window.setTimeout(() => {
      setHighlightedSourceKey((prev) => (prev === key ? null : prev));
    }, 2200);
  }, []);

  const handleCopyMessage = useCallback(
    (msg: ChatMessage) => {
      navigator.clipboard?.writeText(msg.content).catch(() => {});
      setCopiedMsgId(msg.id);
      showToast('Answer copied to clipboard.');
      window.setTimeout(() => setCopiedMsgId(null), 1800);
    },
    [showToast],
  );

  const handleCompileReport = useCallback(
    async (msg: ChatMessage) => {
      if (!activeProject) return;
      setCompilingMsgId(msg.id);
      try {
        const questionMsg = [...messages]
          .reverse()
          .find((m) => m.role === 'user')?.content;
        const compiled = await compileReportFromWorkspace({
          projectId: activeProject.id,
          queryId: isLiveConnected ? msg.queryId ?? null : null,
          researchQuestion: questionMsg || 'Literature synthesis findings',
          reportTitle: `${activeProject.name} · Literature Synthesis`,
          status: 'Finalized',
        });
        navigate(`/reports?reportId=${encodeURIComponent(compiled.id)}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to compile report.');
      } finally {
        setCompilingMsgId(null);
      }
    },
    [activeProject, messages, isLiveConnected, compileReportFromWorkspace, navigate, showToast],
  );

  const handleLibraryExternalSearch = async () => {
    const q = librarySearch.trim();
    if (q.length < 2) {
      showToast('Enter keywords to search literature archives.');
      return;
    }
    if (!isLiveConnected) {
      showToast('Preview mode: showing sample publications.');
      return;
    }
    const sources: Array<'pubmed' | 'europepmc'> = [];
    if (usePubMed) sources.push('pubmed');
    if (useEuropePmc) sources.push('europepmc');
    if (sources.length === 0) sources.push('pubmed', 'europepmc');

    setSearchingLib(true);
    try {
      const res = await apiClient.searchLiterature({ query: q, max_results: 10, sources });
      const mapped = res.publications.map((p) => mapApiPublicationToModel(p));
      setPublications((prev) => {
        const seen = new Set(mapped.map((m) => m.id));
        return [...mapped, ...prev.filter((item) => !seen.has(item.id))];
      });
      setTotalCached((prev) => Math.max(prev, mapped.length));
      showToast(`Indexed ${mapped.length} publications into library.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearchingLib(false);
    }
  };

  const filteredPublications = useMemo(() => {
    const q = deferredLibrarySearch.trim().toLowerCase();
    return publications.filter((pub) => {
      if (sourceFilter === 'open_access' && !openAccessMap[pub.id]) return false;
      if (
        (sourceFilter === 'PubMed' || sourceFilter === 'Europe PMC') &&
        !pub.sourceUrl.toLowerCase().includes(sourceFilter === 'PubMed' ? 'pubmed' : 'europepmc') &&
        !pub.evidenceTags.some((t) => t.toLowerCase().includes(sourceFilter.toLowerCase()))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        pub.title.toLowerCase().includes(q) ||
        pub.abstract.toLowerCase().includes(q) ||
        pub.authors.some((a) => a.toLowerCase().includes(q)) ||
        pub.journal.toLowerCase().includes(q)
      );
    });
  }, [publications, sourceFilter, openAccessMap, deferredLibrarySearch]);

  const handleExportLibrary = (fmt: 'csv' | 'json') => {
    if (fmt === 'csv') {
      downloadCsv(
        'spatialbioai_literature.csv',
        ['Title', 'Journal', 'Year', 'Identifier', 'Match %'],
        publications.map((p) => [p.title, p.journal, p.year, p.doiLabel, p.relevanceScore]),
      );
      showToast('Exported publications CSV.');
    } else {
      downloadJson('spatialbioai_literature.json', { messages, publications });
      showToast('Exported chat & literature JSON.');
    }
  };

  return (
    <div className="flex h-[calc(100vh-88px)] min-h-[540px] w-full overflow-hidden rounded-2xl border border-[#E6ECF2] bg-white shadow-xs animate-page-in">
      {/* Left History Sidebar (ChatGPT Conversations Rail) */}
      {historyOpen && (
        <aside className="hidden md:flex w-[240px] shrink-0 flex-col border-r border-[#EEF2F6] bg-[#F8FAFC]">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-[#EEF2F6]">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex flex-1 items-center gap-2 rounded-lg bg-white border border-[#E2E8F0] px-2.5 py-1.5 text-[12px] font-semibold text-[#0E1F2F] hover:border-[#0D9488] hover:text-[#0F766E] transition-colors cursor-pointer"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 text-[#0D9488]" />
              New chat
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              title="Hide history"
              aria-label="Hide chat history"
              className="ml-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#EBF0F5] hover:text-[#0E1F2F] cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden p-2 space-y-1">
            <p className="px-2 pt-1 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#94A3B8]">
              Recent Queries
            </p>
            {historyItems.length === 0 ? (
              <p className="px-2 py-4 text-[11.5px] text-[#94A3B8]">
                Asked research questions will appear here.
              </p>
            ) : (
              historyItems.map((item) => {
                const active = activeThreadId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleLoadHistoryItem(item)}
                    className={cn(
                      'flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                      active
                        ? 'bg-[#E7EEF4] text-[#0E1F2F] font-medium'
                        : 'text-[#334155] hover:bg-[#EDF2F7]',
                    )}
                  >
                    <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] leading-snug truncate">{item.title}</p>
                      <p className="text-[10px] text-[#64748B] truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="border-t border-[#EEF2F6] p-2">
            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#334155] hover:bg-[#EDF2F7] hover:text-[#0E1F2F] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="h-3.5 w-3.5 text-[#0D9488]" />
                Indexed Library
              </span>
              <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                {totalCached}
              </span>
            </button>
          </div>
        </aside>
      )}

      {/* Center Chat Stage */}
      <div className="flex flex-1 flex-col min-w-0 bg-white">
        {/* Minimal Top Header */}
        <div className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-[#EEF2F6] px-4">
          <div className="flex items-center gap-2 min-w-0">
            {!historyOpen && (
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                title="Show history"
                aria-label="Show chat history"
                className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <h1 className="text-[14px] font-bold text-[#0E1F2F] truncate">
              Literature &amp; RAG
            </h1>
            <div className="hidden sm:block w-[190px]">
              <FilterDropdown
                value={selectedProjectId}
                onChange={setSelectedProjectId}
                options={
                  projects.length > 0
                    ? projects.map((p) => ({ label: p.name, value: p.id }))
                    : [{ label: 'Default Workspace', value: '' }]
                }
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              className="md:hidden h-8"
              onClick={handleNewChat}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="h-8 text-[11.5px]"
              onClick={() => setLibraryOpen(true)}
            >
              <BookOpen className="h-3.5 w-3.5 text-[#0D9488]" />
              Library ({totalCached})
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="hidden sm:inline-flex h-8 text-[11.5px]"
              onClick={() => handleExportLibrary('csv')}
            >
              <FileDown className="h-3.5 w-3.5" />
              CSV
            </Button>
          </div>
        </div>

        {/* Scrollable Conversation Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="mx-auto flex w-full max-w-[780px] flex-col gap-6">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 sm:py-16 text-center space-y-5">
                <AssistantMark size="lg" />
                <div className="space-y-1.5 max-w-md">
                  <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#0E1F2F]">
                    What would you like to research?
                  </h2>
                  <p className="text-[13px] text-[#64748B]">
                    Ask any spatial biology question to retrieve peer-reviewed literature and structured, citation-linked answers.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full pt-2">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => void handleSendMessage(item.prompt)}
                      className="rounded-xl border border-[#E6ECF2] bg-[#F8FAFC] p-3.5 text-left transition-all hover:border-[#0D9488] hover:bg-[#EDF6F7]/40 cursor-pointer"
                    >
                      <p className="text-[12px] font-semibold text-[#0E1F2F]">
                        {item.title}
                      </p>
                      <p className="mt-1 text-[11px] text-[#64748B] line-clamp-2 leading-snug">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.role === 'user') {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl bg-[#EFF4F8] px-4 py-2.5 text-[13.5px] leading-relaxed text-[#0E1F2F]">
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                const sources = msg.sources ?? [];
                const sourcesExpanded = expandedSourcesMsgId === msg.id;

                return (
                  <div key={msg.id} className="w-full space-y-2.5">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#0E1F2F]">
                          SpatialBioAI
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF6F7] px-2 py-0.5 text-[10.5px] font-semibold text-[#0F766E] ring-1 ring-[#BFE0E4]/80">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#0D9488]" />
                          {msg.usedSynthesisModel ? 'Source-Grounded' : 'Retrieved Summary'}
                        </span>
                        {msg.usedCacheFallback && (
                          <Badge variant="warning" className="text-[10px]">
                            Archive Fallback
                          </Badge>
                        )}
                      </div>

                      <StructuredAnswer
                        content={msg.content}
                        onJumpToSource={(num) => handleJumpToSource(msg.id, num)}
                      />

                      {msg.warnings && msg.warnings.length > 0 && (
                        <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11.5px] text-[#92400E] flex items-start gap-2">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#D97706]" />
                          <span>{msg.warnings[0]}</span>
                        </div>
                      )}

                      {/* Compact Action Row (ChatGPT message actions) */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] transition-colors cursor-pointer"
                        >
                          {copiedMsgId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-[#059669]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedMsgId === msg.id ? 'Copied' : 'Copy'}
                        </button>

                        {sources.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSourcesMsgId((prev) =>
                                prev === msg.id ? null : msg.id,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[#0F766E] hover:bg-[#EDF6F7] transition-colors cursor-pointer"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            Sources ({sources.length})
                            {sourcesExpanded ? (
                              <ChevronUp className="h-3 w-3" />
                            ) : (
                              <ChevronDown className="h-3 w-3" />
                            )}
                          </button>
                        )}

                        {msg.queryId && (
                          <button
                            type="button"
                            disabled={compilingMsgId === msg.id}
                            onClick={() => void handleCompileReport(msg)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-[#33638F] hover:bg-[#EBF2F8] transition-colors cursor-pointer"
                          >
                            {compilingMsgId === msg.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FileText className="h-3.5 w-3.5" />
                            )}
                            Compile Report
                          </button>
                        )}
                      </div>

                      {/* Expandable Cited Sources */}
                      {sourcesExpanded && sources.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                          {sources.map((src) => {
                            const key = `${msg.id}-${src.num}`;
                            const active = highlightedSourceKey === key;
                            return (
                              <div
                                key={key}
                                id={`src-card-${key}`}
                                className={cn(
                                  'rounded-xl border border-[#E6ECF2] bg-[#F8FAFC] p-3 space-y-1.5 transition-all',
                                  active && 'border-[#0D9488] ring-2 ring-[#0D9488]/20 bg-[#EDF6F7]/50',
                                )}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#0E1F2F] line-clamp-2">
                                    <span className="shrink-0 rounded bg-[#0E1F2F] px-1.5 py-0.5 text-[9.5px] text-white tabular-nums">
                                      S{src.num}
                                    </span>
                                    {src.title}
                                  </span>
                                  <span className="shrink-0 text-[10px] font-semibold text-[#0F766E] tabular-nums">
                                    {src.relevancePct}%
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#475569] line-clamp-2 leading-relaxed">
                                  “{src.excerpt}”
                                </p>
                                <div className="flex items-center justify-between text-[10.5px] text-[#64748B]">
                                  <span className="truncate">
                                    {src.pmid ? `PMID:${src.pmid}` : src.doi ? `DOI:${src.doi}` : src.journal}
                                  </span>
                                  {src.sourceUrl && src.sourceUrl !== '#' && (
                                    <a
                                      href={src.sourceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-0.5 font-medium text-[#0D9488] hover:underline shrink-0"
                                    >
                                      Open
                                      <ExternalLink className="h-2.5 w-2.5" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center min-h-[30px] pt-1 animate-fade-in">
                <ReasoningText
                  variant="cascade"
                  interval={1800}
                  shimmerDuration={2.2}
                  phrases={
                    cachedOnly
                      ? [
                          'Thinking',
                          'Reading indexed library',
                          'Connecting evidence excerpts',
                          'Forming a response',
                        ]
                      : [
                          'Thinking',
                          'Searching peer-reviewed archives',
                          'Connecting the details',
                          'Verifying citations',
                          'Forming a response',
                        ]
                  }
                />
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Bottom Floating ChatGPT-Style Composer */}
        <div className="shrink-0 px-4 sm:px-6 pb-3 pt-2 bg-gradient-to-t from-white via-white to-white/70">
          <div className="mx-auto w-full max-w-[780px] space-y-1.5">
            <div className="rounded-[24px] border border-[#DCE5EE] bg-white px-4 pt-3.5 pb-2.5 shadow-[0_4px_22px_rgba(14,31,47,0.06)] transition-all duration-200 focus-within:border-[#0D9488]/55 focus-within:shadow-[0_6px_28px_rgba(13,148,136,0.10)]">
              <div className="flex items-start gap-2">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  placeholder="Ask a spatial biology question..."
                  aria-label="Ask a spatial biology research question"
                  className="w-full resize-none bg-transparent text-[14px] leading-[1.5] text-[#0E1F2F] placeholder:text-[#94A3B8] focus:outline-none max-h-[140px]"
                />
                {inputText.length > 0 && !sending && (
                  <button
                    type="button"
                    onClick={() => {
                      setInputText('');
                      textareaRef.current?.focus();
                    }}
                    aria-label="Clear prompt"
                    title="Clear"
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#475569] transition-colors cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Segmented Mode Switch */}
                  <div className="inline-flex items-center rounded-full bg-[#F1F5F9] p-0.5">
                    <button
                      type="button"
                      onClick={() => setCachedOnly(false)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer',
                        !cachedOnly
                          ? 'bg-white text-[#0E1F2F] shadow-xs'
                          : 'text-[#64748B] hover:text-[#0E1F2F]',
                      )}
                    >
                      <Globe className="h-3 w-3 text-[#0D9488]" />
                      Live
                    </button>
                    <button
                      type="button"
                      onClick={() => setCachedOnly(true)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all cursor-pointer',
                        cachedOnly
                          ? 'bg-white text-[#0E1F2F] shadow-xs'
                          : 'text-[#64748B] hover:text-[#0E1F2F]',
                      )}
                    >
                      <Zap className="h-3 w-3 text-[#0D9488]" />
                      Cached
                    </button>
                  </div>

                  {!cachedOnly && (
                    <div className="flex items-center gap-1 pl-0.5">
                      <button
                        type="button"
                        onClick={() => setUsePubMed((v) => !v)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                          usePubMed
                            ? 'bg-[#EDF6F7] text-[#0F766E]'
                            : 'text-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#475569]',
                        )}
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full transition-colors',
                            usePubMed ? 'bg-[#0D9488]' : 'bg-[#CBD5E1]',
                          )}
                        />
                        PubMed
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseEuropePmc((v) => !v)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                          useEuropePmc
                            ? 'bg-[#EDF6F7] text-[#0F766E]'
                            : 'text-[#94A3B8] hover:bg-[#F8FAFC] hover:text-[#475569]',
                        )}
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full transition-colors',
                            useEuropePmc ? 'bg-[#0D9488]' : 'bg-[#CBD5E1]',
                          )}
                        />
                        Europe PMC
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {inputText.trim().length >= 3 && !sending && (
                    <span className="hidden sm:inline text-[10.5px] font-medium text-[#94A3B8]">
                      Enter ↵
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={sending || inputText.trim().length < 3}
                    onClick={() => void handleSendMessage()}
                    aria-label="Send research question"
                    className={cn(
                      'flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full transition-all duration-150',
                      inputText.trim().length >= 3 && !sending
                        ? 'bg-[#0E1F2F] text-white hover:bg-[#17334B] hover:scale-[1.04] active:scale-95 cursor-pointer shadow-xs'
                        : 'bg-[#E2E8F0] text-[#94A3B8] cursor-not-allowed',
                    )}
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowUp className="h-4 w-4" strokeWidth={2.25} />
                    )}
                  </button>
                </div>
              </div>
            </div>
            <p className="text-center text-[10.5px] text-[#94A3B8]">
              Grounded in retrieved peer-reviewed abstracts · Verify citations before publication.
            </p>
          </div>
        </div>
      </div>

      {/* Indexed Literature Library Slide-Over Drawer */}
      {libraryOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#0E1F2F]/35 backdrop-blur-[2px] animate-fade-in"
            onClick={() => setLibraryOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-2xl animate-drawer-right">
            <div className="flex items-center justify-between border-b border-[#E6ECF2] px-5 py-3.5">
              <div>
                <h2 className="text-[15px] font-bold text-[#0E1F2F]">
                  Indexed Literature Library
                </h2>
                <p className="text-[11.5px] text-[#64748B]">
                  {totalCached} cached publications ready for instant lookup
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLibraryOpen(false)}
                aria-label="Close library"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-[#EEF2F6] p-4 space-y-2.5 bg-[#F8FAFC]">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    type="search"
                    value={librarySearch}
                    onChange={(e) => setLibrarySearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleLibraryExternalSearch();
                    }}
                    placeholder="Filter or fetch new PubMed / Europe PMC papers..."
                    className="h-9 w-full rounded-lg border border-[#DCE5EE] bg-white pl-8.5 pr-3 text-[12px] text-[#0E1F2F] placeholder:text-[#94A3B8] focus:border-[#0D9488] focus:outline-none"
                  />
                </div>
                <Button
                  variant="accent"
                  size="sm"
                  disabled={searchingLib}
                  onClick={() => void handleLibraryExternalSearch()}
                >
                  {searchingLib ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Fetch'}
                </Button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'PubMed', label: 'PubMed' },
                      { id: 'Europe PMC', label: 'Europe PMC' },
                      { id: 'open_access', label: 'Open Access' },
                    ] as const
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setSourceFilter(pill.id)}
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer',
                        sourceFilter === pill.id
                          ? 'border-[#0D9488] bg-[#EDF6F7] text-[#0F766E]'
                          : 'border-[#E2E8F0] bg-white text-[#64748B]',
                      )}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleExportLibrary('json')}
                >
                  <FileDown className="h-3.5 w-3.5" />
                  JSON
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {filteredPublications.length === 0 ? (
                <p className="py-12 text-center text-[12.5px] text-[#64748B]">
                  No matching papers in library. Try fetching keywords above.
                </p>
              ) : (
                filteredPublications.map((pub) => (
                  <PublicationCard
                    key={pub.id}
                    publication={pub}
                    onInspectEvidence={setInspectPub}
                  />
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Publication Detail Dialog */}
      <Dialog
        open={Boolean(inspectPub)}
        onClose={() => setInspectPub(null)}
        title={inspectPub?.title ?? 'Publication Evidence'}
        description={
          inspectPub
            ? `${inspectPub.journal} · ${inspectPub.year} · ${inspectPub.doiLabel}`
            : ''
        }
        maxWidthClass="max-w-2xl"
      >
        {inspectPub && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="teal">{inspectPub.relevanceScore}% Relevance Match</Badge>
              {inspectPub.evidenceTags.map((tag) => (
                <Badge key={tag} variant="mono">
                  {tag}
                </Badge>
              ))}
            </div>
            <div className="rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] p-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                Authors
              </p>
              <p className="mt-1 text-[12px] text-[#0E1F2F]">
                {inspectPub.authors.join(', ')}
              </p>
            </div>
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#64748B]">
                Abstract
              </p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-[#334155] max-h-[260px] overflow-y-auto pr-1">
                {inspectPub.abstract}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E6ECF2]">
              {inspectPub.sourceUrl && inspectPub.sourceUrl !== '#' ? (
                <a
                  href={inspectPub.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#33638F] hover:underline"
                >
                  Open Original Publication
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <span className="text-[11.5px] text-[#64748B]">Sample workspace citation</span>
              )}
              <Button
                variant="accent"
                size="sm"
                onClick={() => {
                  const topic = inspectPub.title;
                  setInspectPub(null);
                  setLibraryOpen(false);
                  void handleSendMessage(`Summarize key spatial findings about: ${topic}`);
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ask in Chat
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
