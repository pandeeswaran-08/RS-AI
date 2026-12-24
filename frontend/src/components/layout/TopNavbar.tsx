import { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  Bell,
  HelpCircle,
  UserRound,
  Settings,
  LogOut,
  ChevronDown,
  PanelLeft,
  CheckCheck,
} from 'lucide-react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useAuth } from '@/context/AuthContext';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const routeMeta: Record<string, { title: string; parent: string }> = {
  '/': { title: 'Dashboard', parent: 'Workspace' },
  '/projects': { title: 'Research projects', parent: 'Workspace' },
  '/datasets': { title: 'Datasets', parent: 'Workspace' },
  '/analysis': { title: 'Spatial analysis', parent: 'Workspace' },
  '/agents': { title: 'AI agents', parent: 'Workspace' },
  '/literature': { title: 'Literature & RAG', parent: 'Workspace' },
  '/reports': { title: 'Research reports', parent: 'Workspace' },
  '/settings': { title: 'Settings', parent: 'Account' },
  '/profile': { title: 'User profile', parent: 'Account' },
};

interface TopNavbarProps {
  onOpenMobileMenu: () => void;
  onToggleCollapse: () => void;
  onLogoutClick: () => void;
}

export function TopNavbar({
  onOpenMobileMenu,
  onToggleCollapse,
  onLogoutClick,
}: TopNavbarProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { notifications, markAllNotificationsRead, profile } = useWorkspace();
  const { isAuthenticated } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const isProjectDetail = pathname.startsWith('/projects/') && pathname !== '/projects';
  const meta = isProjectDetail
    ? { title: 'Project details', parent: 'Research projects' }
    : routeMeta[pathname] ?? { title: 'Dashboard', parent: 'Workspace' };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/projects?q=${encodeURIComponent(q)}`);
  };

  return (
    <>
      <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#E6ECF2]/90 bg-white/92 backdrop-blur-md px-4 sm:px-6 shrink-0">
        {/* Left: Collapse Toggle + Breadcrumb */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            className="rounded-md p-1.5 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] lg:hidden cursor-pointer"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            title="Toggle sidebar"
            aria-label="Toggle sidebar"
            className="hidden lg:flex rounded-md p-1.5 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] transition-colors cursor-pointer"
          >
            <PanelLeft className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] min-w-0">
            <span className="hidden sm:inline text-[#64748B] truncate">{meta.parent}</span>
            <span className="hidden sm:inline text-[#CBD5E1]">/</span>
            <span className="font-semibold text-[#0E1F2F] truncate">{meta.title}</span>
          </nav>
        </div>

        {/* Right: Search + Help + Bell + Circular Avatar */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <form onSubmit={handleSearchSubmit} className="relative hidden md:block w-56 lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects..."
              aria-label="Search projects"
              className="h-9 w-full rounded-lg border border-[#E6ECF2] bg-[#F4F7FA] pl-8.5 pr-3 text-[12.5px] text-[#0E1F2F] placeholder:text-[#94A3B8] transition-colors focus:border-[#0D9488] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/15"
            />
          </form>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            aria-label="Help"
            className="flex h-8.5 w-8.5 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] transition-colors cursor-pointer"
          >
            <HelpCircle className="h-[17px] w-[17px]" strokeWidth={1.75} />
          </button>

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
              }}
              aria-label="Notifications"
              className="relative flex h-8.5 w-8.5 items-center justify-center rounded-full text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] transition-colors cursor-pointer"
            >
              <Bell className="h-[17px] w-[17px]" strokeWidth={1.75} />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#0E1F2F] ring-2 ring-white" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#E6ECF2] bg-white shadow-[0_12px_32px_rgba(14,31,47,0.12)] animate-scale-in overflow-hidden z-40">
                <div className="flex items-center justify-between border-b border-[#E6ECF2] px-4 py-2.5 bg-[#F6F8FB]">
                  <span className="font-display text-xs font-semibold text-[#0E1F2F]">
                    Notifications
                  </span>
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D9488] hover:text-[#0F766E] cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark read
                  </button>
                </div>
                <div className="divide-y divide-[#E6ECF2] max-h-72 overflow-y-auto">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={cn(
                        'px-4 py-2.5 hover:bg-[#F6F8FB] transition-colors',
                        !n.read && 'bg-[#EDF6F7]/50',
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-[#0E1F2F]">{n.title}</p>
                        <span className="text-[10px] text-[#94A3B8] shrink-0">{n.time}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">{n.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Profile */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
              }}
              aria-label="User menu"
              className="flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-1.5 hover:bg-[#F1F5F9] transition-colors cursor-pointer"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0E1F2F] text-[11px] font-semibold text-white">
                {profile.initials}
              </span>
              <span className="hidden sm:inline text-[12.5px] font-medium text-[#0E1F2F]">
                {profile.fullName.replace('Dr. ', '')}
              </span>
              <ChevronDown className="hidden sm:inline h-3.5 w-3.5 text-[#64748B]" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-[#E6ECF2] bg-white shadow-[0_12px_32px_rgba(14,31,47,0.12)] animate-scale-in overflow-hidden z-40">
                <div className="border-b border-[#E6ECF2] px-4 py-2.5 bg-[#F6F8FB]">
                  <p className="text-xs font-semibold text-[#0E1F2F] truncate">{profile.fullName}</p>
                  <p className="text-[11px] text-[#64748B] truncate">{profile.email}</p>
                </div>
                <div className="p-1.5 space-y-0.5">
                  <Link
                    to="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0E1F2F]"
                  >
                    <UserRound className="h-3.5 w-3.5 text-[#64748B]" />
                    User profile
                  </Link>
                  <Link
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0E1F2F]"
                  >
                    <Settings className="h-3.5 w-3.5 text-[#64748B]" />
                    Settings
                  </Link>
                  <div className="my-1 border-t border-[#E6ECF2]" />
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onLogoutClick();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {isAuthenticated ? 'Logout' : 'Sign In / Exit Preview'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <Dialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="SpatialBioAI Workspace Guide"
        description="Quick overview of available views."
        maxWidthClass="max-w-md"
      >
        <p className="text-xs leading-relaxed text-[#475569]">
          This preview workspace displays illustrative sample records for projects, datasets,
          spatial plots, agent pipelines, literature items, and draft reports.
        </p>
      </Dialog>
    </>
  );
}
