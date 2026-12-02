import {
  Award,
  BarChart3,
  Bot,
  Briefcase,
  Compass,
  FolderGit2,
  LayoutDashboard,
  Map,
  Pencil,
  X,
} from 'lucide-react';
import type { AppView, StudentProfile } from '../types';
import { StudentAvatar } from './StudentAvatar';

interface NavItem {
  id: AppView;
  label: string;
  icon: typeof LayoutDashboard;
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
  activeCareerTitle: string | null;
  onOpenEditProfile: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  onSelectView,
  profile,
  activeCareerTitle,
  onOpenEditProfile,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-[#0B1120] border-r border-slate-800/80">
      <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-700 flex items-center justify-center border border-violet-400/30 shrink-0">
            <Compass className="w-4 h-4 text-white" aria-hidden="true" />
          </div>
          <span className="font-display font-bold text-base tracking-tight text-slate-50 whitespace-nowrap">
            PathPilot AI
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70"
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
                  ? 'bg-violet-600/20 text-violet-100 border border-violet-500/35'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-violet-300' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/80 space-y-3 bg-[#0D1529]/60">
        {activeCareerTitle && (
          <div className="text-xs text-slate-400 space-y-0.5">
            <div className="flex items-center gap-1.5 text-violet-300 font-medium">
              <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Target Career</span>
            </div>
            <p className="text-slate-200 font-medium truncate">{activeCareerTitle}</p>
          </div>
        )}

        <div className="flex items-center gap-3 pt-1">
          <StudentAvatar name={profile.name} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-100 truncate">
              {profile.name}
            </p>
            <p className="text-xs text-slate-400 truncate">
              {profile.degree} {profile.branch}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenEditProfile();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Edit Profile</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            {navContent}
          </div>
        </div>
      )}
    </>
  );
}
