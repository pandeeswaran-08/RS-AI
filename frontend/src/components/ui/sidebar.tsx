import React, { createContext, useContext, useState } from 'react';
import { NavLink, type NavLinkProps } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SidebarLinkData {
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: number | string;
  shortcut?: string;
  end?: boolean;
  onClick?: () => void;
}

interface SidebarContextProps {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pinned: boolean;
  animate: boolean;
}

const SidebarContext = createContext<SidebarContextProps | undefined>(undefined);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider');
  }
  return context;
};

export function SidebarProvider({
  children,
  open: openProp,
  setOpen: setOpenProp,
  pinned = false,
  animate = true,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  pinned?: boolean;
  animate?: boolean;
}) {
  const [openState, setOpenState] = useState(false);

  const open = openProp !== undefined ? openProp : openState;
  const setOpen = setOpenProp !== undefined ? setOpenProp : setOpenState;

  return (
    <SidebarContext.Provider value={{ open, setOpen, pinned, animate }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function Sidebar({
  children,
  open,
  setOpen,
  pinned = false,
  animate = true,
}: {
  children: React.ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  pinned?: boolean;
  animate?: boolean;
}) {
  return (
    <SidebarProvider open={open} setOpen={setOpen} pinned={pinned} animate={animate}>
      {children}
    </SidebarProvider>
  );
}

export function DesktopSidebar({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  const { open, setOpen, pinned, animate } = useSidebar();

  return (
    <aside
      onMouseEnter={() => {
        if (!pinned) setOpen(true);
      }}
      onMouseLeave={() => {
        if (!pinned) setOpen(false);
      }}
      style={{
        width: animate ? (open ? '252px' : '64px') : '252px',
      }}
      className={cn(
        'no-print hidden lg:flex lg:flex-col sticky top-0 h-screen shrink-0 px-3 py-3 z-30 overflow-hidden',
        'transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[width]',
        className,
      )}
      {...props}
    >
      {children}
    </aside>
  );
}

export function MobileSidebar({
  mobileOpen,
  onCloseMobile,
  className,
  children,
}: {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  if (!mobileOpen) return null;

  return (
    <div className="no-print fixed inset-0 z-50 flex lg:hidden">
      <div
        className="fixed inset-0 bg-[#0E1F2F]/50 backdrop-blur-[2px] animate-fade-in"
        onClick={onCloseMobile}
      />
      <aside
        className={cn(
          'relative z-10 flex h-full w-[272px] max-w-[85vw] flex-col px-3 py-4 shadow-2xl animate-drawer-left',
          className,
        )}
      >
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="absolute right-3.5 top-3.5 z-20 rounded-md p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
        {children}
      </aside>
    </div>
  );
}

export function MobileSidebarTrigger({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open menu"
      className={cn(
        'rounded-md p-1.5 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0E1F2F] lg:hidden cursor-pointer',
        className,
      )}
    >
      <Menu className="h-4.5 w-4.5" />
    </button>
  );
}

export function SidebarLink({
  link,
  className,
  forceExpanded = false,
  ...navProps
}: {
  link: SidebarLinkData;
  className?: string;
  forceExpanded?: boolean;
} & Omit<Partial<NavLinkProps>, 'to' | 'onClick'>) {
  const { open, animate } = useSidebar();
  const isExpanded = forceExpanded || !animate || open;

  return (
    <NavLink
      to={link.href}
      end={link.end}
      onClick={link.onClick}
      title={!isExpanded ? link.label : undefined}
      className={({ isActive }) =>
        cn(
          'group/sidebar relative flex items-center h-9.5 pl-[10px] pr-2.5 rounded-lg text-[13px] transition-colors duration-150 select-none overflow-hidden',
          isActive
            ? 'bg-[#17334B] text-white font-semibold ring-1 ring-[#2DD4BF]/25 shadow-xs'
            : 'text-[#B5C4D4] hover:bg-white/[0.06] hover:text-white font-medium',
          className,
        )
      }
      {...navProps}
    >
      {({ isActive }) => (
        <>
          {isActive && isExpanded && (
            <span
              className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#2DD4BF]"
              aria-hidden="true"
            />
          )}

          <span
            className={cn(
              'flex h-5 w-5 shrink-0 items-center justify-center transition-colors duration-150',
              isActive ? 'text-[#2DD4BF]' : 'text-[#8AA0B5] group-hover/sidebar:text-white',
            )}
          >
            {link.icon}
          </span>

          <span
            className={cn(
              'ml-3.5 flex flex-1 items-center justify-between gap-2 min-w-0 transition-all duration-200 whitespace-nowrap',
              isExpanded
                ? 'opacity-100 translate-x-0 group-hover/sidebar:translate-x-1'
                : 'opacity-0 -translate-x-1 pointer-events-none',
            )}
          >
            <span className="truncate">{link.label}</span>

            {link.shortcut && (
              <kbd className="hidden group-hover/sidebar:inline-flex items-center justify-center h-5 px-1.5 text-[10px] font-medium font-mono text-[#94A3B8] bg-white/[0.08] border border-white/10 rounded-[4px] shrink-0">
                {link.shortcut}
              </kbd>
            )}

            {link.badge !== undefined && (
              <span
                className={cn(
                  'inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 text-[10px] font-semibold rounded-full tabular-nums shrink-0',
                  isActive
                    ? 'bg-[#2DD4BF]/20 text-[#2DD4BF]'
                    : 'bg-white/[0.08] text-[#CBD5E1]',
                )}
              >
                {link.badge}
              </span>
            )}
          </span>
        </>
      )}
    </NavLink>
  );
}
