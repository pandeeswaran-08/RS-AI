import { useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { AppSidebar } from './AppSidebar';
import { TopNavbar } from './TopNavbar';
import { CommandPalette } from './CommandPalette';
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useAuth } from '@/context/AuthContext';

export function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { toastMessage, showToast } = useWorkspace();
  const { logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        navigate('/settings');
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [navigate]);

  const handleConfirmLogout = () => {
    logout();
    showToast(isAuthenticated ? 'Signed out cleanly.' : 'Exited preview workspace.');
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen w-full bg-[#F6F8FB]">
      <AppSidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onLogoutClick={() => setLogoutOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopNavbar
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onLogoutClick={() => setLogoutOpen(true)}
        />

        <main className="print-main flex-1 px-4 py-4 sm:px-6 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />

      <ConfirmationDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={handleConfirmLogout}
        title={isAuthenticated ? 'Sign out of SpatialBioAI?' : 'Exit preview workspace?'}
        description={
          isAuthenticated
            ? 'Your projects and uploaded datasets remain saved in your workspace.'
            : 'Return to the sign-in screen to create or access a saved account.'
        }
        confirmLabel={isAuthenticated ? 'Sign Out' : 'Exit Preview'}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-white/10 bg-[#0E1F2F] px-4 py-2.5 text-xs font-medium text-white shadow-xl animate-page-in"
        >
          <CheckCircle2 className="h-4 w-4 text-[#2DD4BF] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
