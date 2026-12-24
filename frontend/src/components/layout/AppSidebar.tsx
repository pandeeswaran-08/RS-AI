import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  SquarePen,
  Search,
  LayoutGrid,
  FlaskConical,
  Database,
  Microscope,
  Workflow,
  BookOpen,
  FileText,
  Settings,
  UserRound,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  FolderOpen,
} from 'lucide-react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { cn } from '@/lib/utils';

interface AppSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogoutClick: () => void;
  onOpenSearch: () => void;
}

function BrandMark() {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#0E1F2F]">
      <FlaskConical className="h-[19px] w-[19px]" strokeWidth={1.85} aria-hidden="true" />
    </span>
  );
}

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogoutClick,
  onOpenSearch,
}: AppSidebarProps) {
  const navigate = useNavigate();
  const { projects, datasets, agents, reports, profile, isLiveConnected } = useWorkspace();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);

  const runningAgentsCount = useMemo(
    () => agents.filter((a) => a.status === 'Running').length,
    [agents],
  );

  const recentItems = useMemo(() => {
    const projectItems = projects.slice(0, 4).map((p) => ({
      id: `proj-${p.id}`,
      label: p.name,
      sub: p.tissueType,
      to: `/projects/${p.id}`,
      kind: 'project' as const,
    }));
    const reportItems = reports.slice(0, 2).map((r) => ({
      id: `rep-${r.id}`,
      label: r.title,
      sub: r.status,
      to: `/reports?reportId=${encodeURIComponent(r.id)}`,
      kind: 'report' as const,
    }));
    return [...projectItems, ...reportItems].slice(0, 6);
  }, [projects, reports]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    if (accountMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [accountMenuOpen]);

  const navItems = useMemo(
    () => [
      { label: 'Dashboard', to: '/', end: true, icon: LayoutGrid },
      {
        label: 'Research Projects',
        to: '/projects',
        icon: FlaskConical,
        count: projects.length || undefined,
      },
      {
        label: 'Datasets',
        to: '/datasets',
        icon: Database,
        count: datasets.length || undefined,
      },
      { label: 'Spatial Analysis', to: '/analysis', icon: Microscope },
      {
        label: 'AI Agents',
        to: '/agents',
        icon: Workflow,
        liveDot: runningAgentsCount > 0,
      },
      { label: 'Literature & RAG', to: '/literature', icon: BookOpen },
      {
        label: 'Research Reports',
        to: '/reports',
        icon: FileText,
        count: reports.length || undefined,
      },
    ],
    [projects.length, datasets.length, runningAgentsCount, reports.length],
  );

  const renderContent = (isMobile = false) => {
    const isNarrow = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col bg-[#F7F9FB] text-[#0E1F2F] border-r border-[#E6ECF2] select-none">
        {/* Header row (ChatGPT style: brand left, collapse icon right) */}
        <div
          className={cn(
            'flex h-14 items-center shrink-0',
            isNarrow ? 'justify-center px-2' : 'justify-between px-3',
          )}
        >
          {isNarrow ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Open sidebar"
              aria-label="Open sidebar"
              className="group relative flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[#EBF0F5] transition-colors cursor-pointer"
            >
              <span className="transition-opacity duration-150 group-hover:opacity-0">
                <BrandMark />
              </span>
              <PanelLeftOpen
                className="absolute h-[18px] w-[18px] text-[#334155] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                strokeWidth={1.7}
              />
            </button>
          ) : (
            <>
              <NavLink
                to="/"
                onClick={isMobile ? onCloseMobile : undefined}
                className="flex items-center gap-2.5 min-w-0 rounded-lg px-1.5 py-1 hover:bg-[#EBF0F5] transition-colors"
              >
                <BrandMark />
                <span className="text-[14.5px] font-bold tracking-[-0.02em] text-[#0E1F2F] truncate">
                  SpatialBioAI
                </span>
              </NavLink>

              {isMobile ? (
                <button
                  type="button"
                  onClick={onCloseMobile}
                  aria-label="Close sidebar"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#EBF0F5] hover:text-[#0E1F2F] cursor-pointer"
                >
                  <X className="h-4.5 w-4.5" strokeWidth={1.75} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  title="Close sidebar"
                  aria-label="Close sidebar"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#EBF0F5] hover:text-[#0E1F2F] transition-colors cursor-pointer"
                >
                  <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.65} />
                </button>
              )}
            </>
          )}
        </div>

        {/* Top Quick Actions (ChatGPT: New study + Search workspace) */}
        <div className={cn('space-y-0.5 shrink-0 pb-2', isNarrow ? 'px-2' : 'px-2.5')}>
          <button
            type="button"
            onClick={() => {
              if (isMobile) onCloseMobile();
              navigate('/projects?new=1');
            }}
            title={isNarrow ? 'New project' : undefined}
            className={cn(
              'flex w-full items-center rounded-lg text-[13.5px] font-medium text-[#0E1F2F] hover:bg-[#EBF0F5] transition-colors cursor-pointer',
              isNarrow ? 'h-9.5 w-9.5 mx-auto justify-center' : 'h-9.5 gap-2.5 px-2.5',
            )}
          >
            <SquarePen className="h-[17px] w-[17px] shrink-0 text-[#0E1F2F]" strokeWidth={1.75} />
            {!isNarrow && <span className="truncate">New project</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isMobile) onCloseMobile();
              onOpenSearch();
            }}
            title={isNarrow ? 'Search workspace (Ctrl+K)' : undefined}
            className={cn(
              'group flex w-full items-center rounded-lg text-[13.5px] font-normal text-[#334155] hover:bg-[#EBF0F5] hover:text-[#0E1F2F] transition-colors cursor-pointer',
              isNarrow ? 'h-9.5 w-9.5 mx-auto justify-center' : 'h-9.5 justify-between px-2.5',
            )}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Search className="h-[17px] w-[17px] shrink-0 text-[#475569]" strokeWidth={1.75} />
              {!isNarrow && <span className="truncate">Search workspace</span>}
            </span>
            {!isNarrow && (
              <kbd className="hidden group-hover:inline-flex items-center rounded-[4px] border border-[#DCE5EE] bg-white px-1.5 py-0.5 text-[10px] font-mono text-[#64748B]">
                ⌘K
              </kbd>
            )}
          </button>
        </div>

        {/* Scrollable Navigation + Recent History */}
        <div
          className={cn(
            'flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] pb-3 space-y-5',
            isNarrow ? 'px-2' : 'px-2.5',
          )}
        >
          {/* Main Modules */}
          <nav className="space-y-0.5" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={isMobile ? onCloseMobile : undefined}
                  title={isNarrow ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center rounded-lg text-[13.5px] transition-colors',
                      isNarrow ? 'h-9.5 w-9.5 mx-auto justify-center' : 'h-9 justify-between px-2.5',
                      isActive
                        ? 'bg-[#E7EEF4] text-[#0E1F2F] font-semibold'
                        : 'text-[#334155] hover:bg-[#EDF2F7] hover:text-[#0E1F2F] font-normal',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={cn(
                            'h-[17px] w-[17px] shrink-0 transition-colors',
                            isActive ? 'text-[#0D9488]' : 'text-[#475569] group-hover:text-[#0E1F2F]',
                          )}
                          strokeWidth={isActive ? 1.9 : 1.65}
                        />
                        {!isNarrow && <span className="truncate">{item.label}</span>}
                      </span>

                      {!isNarrow && (
                        <>
                          {item.liveDot && (
                            <span
                              className="h-2 w-2 rounded-full bg-[#0D9488] shrink-0"
                              aria-label="Running"
                            />
                          )}
                          {!item.liveDot && item.count !== undefined && (
                            <span className="text-[11px] font-medium text-[#64748B] tabular-nums shrink-0">
                              {item.count}
                            </span>
                          )}
                        </>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Recent Projects & Reports (ChatGPT Recents style) */}
          {!isNarrow && recentItems.length > 0 && (
            <div className="space-y-1">
              <p className="px-2.5 pb-0.5 text-[11.5px] font-medium text-[#64748B]">
                Recent
              </p>
              <div className="space-y-0.5">
                {recentItems.map((entry) => (
                  <NavLink
                    key={entry.id}
                    to={entry.to}
                    onClick={isMobile ? onCloseMobile : undefined}
                    className="group flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-[#334155] hover:bg-[#EDF2F7] hover:text-[#0E1F2F] transition-colors"
                  >
                    {entry.kind === 'project' ? (
                      <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] group-hover:text-[#0D9488]" strokeWidth={1.65} />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] group-hover:text-[#33638F]" strokeWidth={1.65} />
                    )}
                    <span className="truncate">{entry.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom User Profile Trigger + Upward Popover Menu (ChatGPT bottom-left style) */}
        <div
          ref={accountRef}
          className={cn(
            'relative border-t border-[#E6ECF2] p-2 shrink-0',
            isNarrow && 'flex justify-center',
          )}
        >
          <button
            type="button"
            onClick={() => setAccountMenuOpen((v) => !v)}
            title={isNarrow ? `${profile.fullName} · Account` : undefined}
            className={cn(
              'flex items-center rounded-xl transition-colors hover:bg-[#EBF0F5] cursor-pointer text-left',
              isNarrow ? 'h-10 w-10 justify-center' : 'w-full gap-2.5 px-2 py-2',
            )}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0E1F2F] text-[11.5px] font-semibold text-white">
              {profile.initials}
            </span>
            {!isNarrow && (
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-[#0E1F2F] truncate leading-tight">
                  {profile.fullName}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B] truncate leading-tight">
                  {isLiveConnected ? 'Workspace' : 'Preview'}
                </p>
              </div>
            )}
          </button>

          {accountMenuOpen && (
            <div
              className={cn(
                'absolute bottom-[calc(100%+6px)] z-50 w-56 rounded-xl border border-[#DCE5EE] bg-white p-1.5 shadow-[0_12px_32px_rgba(14,31,47,0.14)] animate-scale-in',
                isNarrow ? 'left-2' : 'left-2 right-2 w-auto',
              )}
            >
              <div className="px-2.5 py-2 border-b border-[#EEF2F6] mb-1">
                <p className="text-[12.5px] font-semibold text-[#0E1F2F] truncate">
                  {profile.fullName}
                </p>
                <p className="text-[11px] text-[#64748B] truncate">{profile.email}</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  if (isMobile) onCloseMobile();
                  navigate('/profile');
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] transition-colors cursor-pointer"
              >
                <UserRound className="h-4 w-4 text-[#64748B]" strokeWidth={1.65} />
                <span>User Profile</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  if (isMobile) onCloseMobile();
                  navigate('/settings');
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Settings className="h-4 w-4 text-[#64748B]" strokeWidth={1.65} />
                  <span>Settings</span>
                </span>
                <kbd className="text-[10px] font-mono text-[#94A3B8]">⌘,</kbd>
              </button>

              <div className="my-1 h-px bg-[#EEF2F6]" />

              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  if (isMobile) onCloseMobile();
                  onLogoutClick();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.65} />
                <span>Log out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={cn(
          'no-print hidden lg:block shrink-0 sticky top-0 h-screen z-30 transition-[width] duration-200 ease-out',
          collapsed ? 'w-[56px]' : 'w-[260px]',
        )}
      >
        {renderContent(false)}
      </aside>

      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0E1F2F]/40 backdrop-blur-[2px] animate-fade-in"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-[264px] max-w-[84vw] shadow-2xl animate-drawer-left">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
