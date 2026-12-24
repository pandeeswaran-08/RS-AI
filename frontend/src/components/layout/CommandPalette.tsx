import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  Command,
  LayoutGrid,
  FlaskConical,
  Database,
  Microscope,
  Workflow,
  BookOpen,
  FileText,
  Settings,
  UserRound,
  Plus,
  ArrowRight,
} from 'lucide-react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { cn } from '@/lib/utils';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface CommandEntry {
  id: string;
  category: 'Quick Action' | 'Page' | 'Project' | 'Dataset' | 'Report';
  title: string;
  subtitle: string;
  to: string;
  icon: typeof LayoutGrid;
}

const STATIC_ENTRIES: CommandEntry[] = [
  {
    id: 'act-new-proj',
    category: 'Quick Action',
    title: 'Create Research Project',
    subtitle: 'Open project creation dialog',
    to: '/projects?new=1',
    icon: Plus,
  },
  {
    id: 'page-dashboard',
    category: 'Page',
    title: 'Dashboard',
    subtitle: 'Overview KPIs & cohort summary',
    to: '/',
    icon: LayoutGrid,
  },
  {
    id: 'page-projects',
    category: 'Page',
    title: 'Research Projects',
    subtitle: 'Manage cohorts and tissue studies',
    to: '/projects',
    icon: FlaskConical,
  },
  {
    id: 'page-datasets',
    category: 'Page',
    title: 'Datasets',
    subtitle: 'Upload and inspect spatial files',
    to: '/datasets',
    icon: Database,
  },
  {
    id: 'page-analysis',
    category: 'Page',
    title: 'Spatial Analysis',
    subtitle: 'Gene expression, clusters & neighborhoods',
    to: '/analysis',
    icon: Microscope,
  },
  {
    id: 'page-agents',
    category: 'Page',
    title: 'AI Agents',
    subtitle: 'Orchestrate multi-agent evidence workflow',
    to: '/agents',
    icon: Workflow,
  },
  {
    id: 'page-literature',
    category: 'Page',
    title: 'Literature & RAG',
    subtitle: 'Search publications & synthesize citations',
    to: '/literature',
    icon: BookOpen,
  },
  {
    id: 'page-reports',
    category: 'Page',
    title: 'Research Reports',
    subtitle: 'Compile & export structured reports',
    to: '/reports',
    icon: FileText,
  },
  {
    id: 'page-settings',
    category: 'Page',
    title: 'Settings',
    subtitle: 'Workspace & notification preferences',
    to: '/settings',
    icon: Settings,
  },
  {
    id: 'page-profile',
    category: 'Page',
    title: 'User Profile',
    subtitle: 'Account & researcher details',
    to: '/profile',
    icon: UserRound,
  },
];

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { projects, datasets, reports } = useWorkspace();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const entries = useMemo(() => {
    const projectEntries: CommandEntry[] = projects.map((p) => ({
      id: `proj-${p.id}`,
      category: 'Project',
      title: p.name,
      subtitle: `${p.tissueType} · ${p.organism} · ${p.status}`,
      to: `/projects/${p.id}`,
      icon: FlaskConical,
    }));

    const datasetEntries: CommandEntry[] = datasets.map((d) => ({
      id: `ds-${d.id}`,
      category: 'Dataset',
      title: d.name,
      subtitle: `${d.format} · ${d.tissueType} · ${d.status}`,
      to: `/analysis?datasetId=${encodeURIComponent(d.id)}`,
      icon: Database,
    }));

    const reportEntries: CommandEntry[] = reports.map((r) => ({
      id: `rep-${r.id}`,
      category: 'Report',
      title: r.title,
      subtitle: `${r.projectName} · ${r.status}`,
      to: `/reports?reportId=${encodeURIComponent(r.id)}`,
      icon: FileText,
    }));

    const all = [
      ...STATIC_ENTRIES,
      ...projectEntries,
      ...datasetEntries,
      ...reportEntries,
    ];

    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 12);

    return all
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [projects, datasets, reports, query]);

  const selectEntry = (entry: CommandEntry) => {
    onClose();
    navigate(entry.to);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((idx) => (entries.length ? (idx + 1) % entries.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((idx) =>
          entries.length ? (idx - 1 + entries.length) % entries.length : 0,
        );
      } else if (e.key === 'Enter' && entries[activeIndex]) {
        e.preventDefault();
        selectEntry(entries[activeIndex]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-[#0E1F2F]/40 backdrop-blur-[2px] px-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Quick workspace search"
    >
      <div className="fixed inset-0" onClick={onClose} />

      <div className="relative z-10 w-full max-w-xl rounded-xl border border-[#DCE5EE] bg-white shadow-2xl overflow-hidden animate-scale-in">
        <div className="flex items-center px-4 border-b border-[#E6ECF2]">
          <Search className="h-[17px] w-[17px] text-[#64748B] mr-3 shrink-0" strokeWidth={1.75} />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            className="flex-1 bg-transparent py-3.5 outline-none text-[13.5px] text-[#0E1F2F] placeholder:text-[#94A3B8]"
            placeholder="Jump to pages, research projects, datasets, or reports..."
          />
          <kbd
            onClick={onClose}
            className="hidden sm:inline-flex items-center justify-center h-5 px-1.5 ml-2 text-[10px] font-medium font-mono text-[#64748B] bg-[#F4F7FA] border border-[#E2E8F0] rounded-[4px] cursor-pointer hover:text-[#0E1F2F]"
          >
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="ml-2 p-1 rounded-md text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-2 space-y-0.5">
          {entries.length === 0 ? (
            <div className="py-10 flex flex-col items-center justify-center text-center">
              <Command className="h-6 w-6 text-[#CBD5E1] mb-2" strokeWidth={1.5} />
              <p className="text-[12.5px] font-medium text-[#64748B]">
                No matching workspace items for “{query}”
              </p>
            </div>
          ) : (
            entries.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectEntry(item)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer',
                    isSelected ? 'bg-[#EDF6F7] text-[#0E1F2F]' : 'text-[#334155] hover:bg-[#F8FAFC]',
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={cn(
                        'flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg border',
                        isSelected
                          ? 'border-[#BFE0E4] bg-white text-[#0D9488]'
                          : 'border-[#E6ECF2] bg-[#F8FAFC] text-[#64748B]',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold truncate">{item.title}</p>
                      <p className="text-[11px] text-[#64748B] truncate">{item.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#64748B]">
                      {item.category}
                    </span>
                    {isSelected && <ArrowRight className="h-3.5 w-3.5 text-[#0D9488]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
