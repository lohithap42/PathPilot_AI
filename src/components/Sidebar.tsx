import { memo, useRef } from 'react';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';
import {
  Award,
  BarChart3,
  Bot,
  Briefcase,
  Compass,
  FolderGit2,
  LayoutDashboard,
  LogOut,
  Map,
  Pencil,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { AppView, StudentProfile } from '../types';
import { StudentAvatar } from './StudentAvatar';

interface NavItem {
  id: AppView;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'careers', label: 'Career Discovery', icon: Compass },
  { id: 'skills', label: 'Skill Gap', icon: BarChart3 },
  { id: 'roadmap', label: 'Roadmap', icon: Map },
  { id: 'projects', label: 'Project Builder', icon: FolderGit2 },
  { id: 'opportunities', label: 'Opportunities', icon: Award },
  { id: 'agent', label: 'AI Career Agent', icon: Bot },
];

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  profile: StudentProfile;
  accountEmail: string;
  activeCareerTitle: string | null;
  onOpenEditProfile: () => void;
  onRequestLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar = memo(function Sidebar({
  activeView,
  onSelectView,
  profile,
  accountEmail,
  activeCareerTitle,
  onOpenEditProfile,
  onRequestLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);
  useDialogFocusTrap(mobileOpen, mobileDrawerRef, onCloseMobile);

  const navContent = (
    <div className="flex flex-col h-full pp-sidebar border-r">
      <div className="flex items-center justify-between px-5 py-5 border-b pp-divider">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-700 flex items-center justify-center border border-violet-400/30 shrink-0">
            <Compass className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <span className="font-display font-bold text-base tracking-tight pp-text-primary whitespace-nowrap">
            PathPilot AI
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-lg pp-text-muted hover:text-[var(--pp-text-primary)] hover:bg-slate-200/70 dark:hover:bg-slate-800/70"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-violet-600/12 dark:bg-violet-600/20 text-violet-900 dark:text-violet-100 border border-violet-500/35'
                  : 'pp-text-muted hover:text-[var(--pp-text-primary)] hover:bg-slate-100 dark:hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-violet-700 dark:text-violet-300' : 'pp-text-muted'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t pp-sidebar-footer space-y-3">
        {activeCareerTitle && (
          <div className="text-xs pp-text-muted space-y-0.5">
            <div className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300 font-medium">
              <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Target Career</span>
            </div>
            <p className="pp-text-primary font-medium truncate">{activeCareerTitle}</p>
          </div>
        )}

        <div className="flex items-center gap-3 pt-1">
          <StudentAvatar name={profile.name} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold pp-text-primary truncate">
              {profile.name}
            </p>
            <p className="text-xs pp-text-muted truncate">
              {profile.degree} {profile.branch}
            </p>
            <p className="text-[11px] pp-text-muted truncate">{accountEmail}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onOpenEditProfile();
              onCloseMobile();
            }}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium border pp-btn-secondary rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onRequestLogout();
            }}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium border pp-btn-secondary rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside aria-label="Sidebar" className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 backdrop-blur-xs"
            style={{ backgroundColor: 'var(--pp-overlay)' }}
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div
            ref={mobileDrawerRef}
            id="mobile-navigation-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            className="relative w-72 max-w-[85vw] h-full z-10 focus:outline-none"
          >
            {navContent}
          </div>
        </div>
      )}
    </>
  );
});
