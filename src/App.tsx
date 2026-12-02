import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, Pencil, X } from 'lucide-react';
import { CareerAgentView } from './components/CareerAgentView';
import { CareerDiscoveryView } from './components/CareerDiscoveryView';
import { DashboardView } from './components/DashboardView';
import { OnboardingForm } from './components/OnboardingForm';
import { OpportunitiesView } from './components/OpportunitiesView';
import { ProjectBuilderView } from './components/ProjectBuilderView';
import { RoadmapView } from './components/RoadmapView';
import { NAV_ITEMS, Sidebar } from './components/Sidebar';
import { SkillGapView } from './components/SkillGapView';
import { SEED_OPPORTUNITIES } from './data/opportunities';
import type {
  AppView,
  CareerPath,
  CareerProject,
  ChatMessage,
  LearningRoadmap,
  Opportunity,
  OpportunityTrackingStatus,
  PathPilotState,
  ProjectStatus,
  StudentProfile,
} from './types';
import {
  analyzeSkillGap,
  calculateDashboardProgress,
  normalizeSkill,
} from './utils/careerLogic';
import {
  clearPersistedState,
  getDefaultState,
  loadPersistedState,
  savePersistedState,
} from './utils/storage';

export default function App() {
  const [state, setState] = useState<PathPilotState>(() => loadPersistedState());
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);

  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  const activeCareer = useMemo<CareerPath | null>(() => {
    if (!state.selectedCareerId) return null;
    return (
      state.discoveredCareers.find((c) => c.id === state.selectedCareerId) ??
      null
    );
  }, [state.discoveredCareers, state.selectedCareerId]);

  const skillGap = useMemo(() => {
    if (!state.profile || !activeCareer) return null;
    return analyzeSkillGap(state.profile.skills, activeCareer.requiredSkills);
  }, [state.profile, activeCareer]);

  const progressSummary = useMemo(() => {
    return calculateDashboardProgress({
      roadmap: state.roadmap,
      completedTaskIds: state.completedTaskIds,
      weeklyGoals: state.weeklyGoals,
      projects: state.projects,
      projectStatuses: state.projectStatuses,
      readinessPercent: skillGap?.readinessPercent ?? 0,
    });
  }, [
    state.roadmap,
    state.completedTaskIds,
    state.weeklyGoals,
    state.projects,
    state.projectStatuses,
    skillGap,
  ]);

  const allOpportunities = useMemo(
    () => [...state.customOpportunities, ...SEED_OPPORTUNITIES],
    [state.customOpportunities]
  );

  const savedOpportunitiesCount = useMemo(
    () =>
      Object.values(state.opportunityStatuses).filter(
        (status) => status && status !== 'none'
      ).length,
    [state.opportunityStatuses]
  );

  const handleSaveProfile = (updatedProfile: StudentProfile) => {
    setState((prev) => ({
      ...prev,
      profile: updatedProfile,
    }));
    setEditProfileOpen(false);
  };

  const handleCareersDiscovered = (careers: CareerPath[]) => {
    const safeCareers = Array.isArray(careers)
      ? careers.filter((c): c is CareerPath => Boolean(c && c.id && c.title))
      : [];
    if (safeCareers.length === 0) return;

    setState((prev) => ({
      ...prev,
      discoveredCareers: safeCareers,
      selectedCareerId:
        prev.selectedCareerId &&
        safeCareers.some((c) => c.id === prev.selectedCareerId)
          ? prev.selectedCareerId
          : (safeCareers[0]?.id ?? null),
    }));
  };

  const handleSelectCareer = (careerId: string) => {
    setState((prev) => ({
      ...prev,
      selectedCareerId: careerId,
    }));
  };

  const handleAddLearnedSkill = (skill: string) => {
    const trimmed = skill.trim();
    if (!trimmed) return;
    setState((prev) => {
      if (!prev.profile) return prev;
      const targetNorm = normalizeSkill(trimmed);
      const alreadyHas = prev.profile.skills.some(
        (s) => normalizeSkill(s) === targetNorm
      );
      if (alreadyHas) return prev;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          skills: [...prev.profile.skills, trimmed],
          updatedAt: new Date().toISOString(),
        },
      };
    });
  };

  const handleRoadmapGenerated = (roadmap: LearningRoadmap) => {
    if (!roadmap || !Array.isArray(roadmap.weeks)) return;
    setState((prev) => ({
      ...prev,
      roadmap,
      completedTaskIds: [],
    }));
  };

  const handleToggleTask = (taskId: string) => {
    setState((prev) => {
      const exists = prev.completedTaskIds.includes(taskId);
      return {
        ...prev,
        completedTaskIds: exists
          ? prev.completedTaskIds.filter((id) => id !== taskId)
          : [...prev.completedTaskIds, taskId],
      };
    });
  };

  const handleProjectsGenerated = (
    projects: CareerProject[],
    careerTitle: string
  ) => {
    const safeProjects = Array.isArray(projects)
      ? projects.filter((p): p is CareerProject => Boolean(p && p.id && p.title))
      : [];
    if (safeProjects.length === 0) return;
    setState((prev) => ({
      ...prev,
      projects: safeProjects,
      projectsCareerTitle: careerTitle,
    }));
  };

  const handleResetDemo = () => {
    clearPersistedState();
    setState(getDefaultState(false));
    setEditProfileOpen(false);
    setActiveView('dashboard');
  };

  const handleUpdateProjectStatus = (
    projectId: string,
    status: ProjectStatus
  ) => {
    setState((prev) => ({
      ...prev,
      projectStatuses: {
        ...prev.projectStatuses,
        [projectId]: status,
      },
    }));
  };

  const handleToggleWeeklyGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId ? { ...g, completed: !g.completed } : g
      ),
    }));
  };

  const handleAddWeeklyGoal = (title: string, targetHours: number) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: [
        {
          id: `goal-${Date.now()}`,
          title,
          targetHours,
          completed: false,
          createdAt: new Date().toISOString(),
        },
        ...prev.weeklyGoals,
      ],
    }));
  };

  const handleDeleteWeeklyGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.filter((g) => g.id !== goalId),
    }));
  };

  const handleUpdateOpportunityStatus = (
    id: string,
    status: OpportunityTrackingStatus
  ) => {
    setState((prev) => ({
      ...prev,
      opportunityStatuses: {
        ...prev.opportunityStatuses,
        [id]: status,
      },
    }));
  };

  const handleAddCustomOpportunity = (opp: Opportunity) => {
    setState((prev) => ({
      ...prev,
      customOpportunities: [opp, ...prev.customOpportunities],
      opportunityStatuses: {
        ...prev.opportunityStatuses,
        [opp.id]: 'saved',
      },
    }));
  };

  const handleAddChatMessages = (newMessages: ChatMessage[]) => {
    const valid = Array.isArray(newMessages)
      ? newMessages.filter(
          (m): m is ChatMessage =>
            Boolean(m) &&
            typeof m.id === 'string' &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string'
        )
      : [];
    if (valid.length === 0) return;
    setState((prev) => ({
      ...prev,
      chatMessages: [...prev.chatMessages, ...valid],
    }));
  };

  const handleClearChat = () => {
    setState((prev) => ({
      ...prev,
      chatMessages: [],
    }));
  };

  // Onboarding gate if profile has not been saved yet
  if (!state.profile) {
    return (
      <div className="min-h-screen bg-[#080D1A] text-slate-100 relative overflow-x-hidden">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.16),_transparent_55%)]"
          aria-hidden="true"
        />
        <main className="relative max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="rounded-2xl bg-[#11182C]/95 border border-slate-800/90 p-5 sm:p-7 shadow-xl">
            <OnboardingForm mode="onboarding" onSave={handleSaveProfile} />
          </div>
        </main>
      </div>
    );
  }

  const currentNavLabel =
    NAV_ITEMS.find((n) => n.id === activeView)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-[#080D1A] text-slate-100 flex">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        profile={state.profile}
        activeCareerTitle={activeCareer?.title ?? null}
        onOpenEditProfile={() => setEditProfileOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col relative">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.12),_transparent_65%)]"
          aria-hidden="true"
        />

        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-30 bg-[#080D1A]/85 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/70"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">
                PathPilot AI
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-100 truncate">
                {currentNavLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditProfileOpen(true)}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Pencil className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
            <span>Edit Profile</span>
          </button>
        </header>

        <main className="relative flex-1 px-4 sm:px-8 py-6 max-w-6xl w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeView === 'dashboard' && (
                <DashboardView
                  profile={state.profile}
                  activeCareer={activeCareer}
                  skillGap={skillGap}
                  progress={progressSummary}
                  weeklyGoals={state.weeklyGoals}
                  savedOpportunitiesCount={savedOpportunitiesCount}
                  onToggleWeeklyGoal={handleToggleWeeklyGoal}
                  onAddWeeklyGoal={handleAddWeeklyGoal}
                  onDeleteWeeklyGoal={handleDeleteWeeklyGoal}
                  onNavigate={setActiveView}
                />
              )}

              {activeView === 'careers' && (
                <CareerDiscoveryView
                  profile={state.profile}
                  careers={state.discoveredCareers}
                  selectedCareerId={state.selectedCareerId}
                  onCareersDiscovered={handleCareersDiscovered}
                  onSelectCareer={handleSelectCareer}
                  onNavigate={setActiveView}
                />
              )}

              {activeView === 'skills' && (
                <SkillGapView
                  profile={state.profile}
                  careers={state.discoveredCareers}
                  activeCareer={activeCareer}
                  skillGap={skillGap}
                  onSelectCareer={handleSelectCareer}
                  onAddLearnedSkill={handleAddLearnedSkill}
                  onNavigate={setActiveView}
                />
              )}

              {activeView === 'roadmap' && (
                <RoadmapView
                  profile={state.profile}
                  activeCareer={activeCareer}
                  skillGap={skillGap}
                  roadmap={state.roadmap}
                  completedTaskIds={state.completedTaskIds}
                  onRoadmapGenerated={handleRoadmapGenerated}
                  onToggleTask={handleToggleTask}
                />
              )}

              {activeView === 'projects' && (
                <ProjectBuilderView
                  profile={state.profile}
                  activeCareer={activeCareer}
                  skillGap={skillGap}
                  projects={state.projects}
                  projectsCareerTitle={state.projectsCareerTitle}
                  projectStatuses={state.projectStatuses}
                  onProjectsGenerated={handleProjectsGenerated}
                  onUpdateProjectStatus={handleUpdateProjectStatus}
                />
              )}

              {activeView === 'opportunities' && (
                <OpportunitiesView
                  opportunities={allOpportunities}
                  statuses={state.opportunityStatuses}
                  onUpdateStatus={handleUpdateOpportunityStatus}
                  onAddCustomOpportunity={handleAddCustomOpportunity}
                />
              )}

              {activeView === 'agent' && (
                <CareerAgentView
                  profile={state.profile}
                  activeCareer={activeCareer}
                  skillGap={skillGap}
                  messages={state.chatMessages}
                  onAddMessages={handleAddChatMessages}
                  onClearChat={handleClearChat}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Edit Profile Modal */}
      {editProfileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-heading"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs"
        >
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#11182C] border border-slate-700/90 p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <h2
                id="edit-profile-heading"
                className="text-lg font-bold text-slate-50"
              >
                Edit Student Profile
              </h2>
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                aria-label="Close edit profile modal"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <OnboardingForm
              mode="edit"
              initialProfile={state.profile}
              onSave={handleSaveProfile}
              onCancel={() => setEditProfileOpen(false)}
              onResetDemo={handleResetDemo}
            />
          </div>
        </div>
      )}
    </div>
  );
}
