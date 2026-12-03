import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Compass, LogOut, Menu, Pencil, X } from 'lucide-react';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { LegacyMigrationBanner } from './components/LegacyMigrationBanner';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { NAV_ITEMS, Sidebar } from './components/Sidebar';
import { ThemeToggle } from './components/ThemeToggle';
import { useDialogFocusTrap } from './hooks/useDialogFocusTrap';
import { SEED_OPPORTUNITIES } from './data/opportunities';
import type {
  AppView,
  AuthUser,
  CareerPath,
  CareerProject,
  ChatMessage,
  LearningRoadmap,
  Opportunity,
  OpportunityTrackingStatus,
  PathPilotState,
  ProjectEvidence,
  ProjectStatus,
  StudentProfile,
  ThemeMode,
} from './types';
import {
  clearAiResponseCache,
  fetchSessionStatusApi,
  fetchUserDataApi,
  isAbortError,
  logoutApi,
  migrateLegacyDataApi,
  saveUserDataApi,
  type AuthResponsePayload,
} from './utils/api';
import {
  analyzeCareerReadinessEvidence,
  analyzeSkillGap,
  calculateDashboardProgress,
  computePersonalizedNextAction,
  createUniqueId,
  generateSemesterWeeklyGoals,
  normalizeCareerPaths,
  normalizeCareerProjects,
  normalizeLearningRoadmap,
  normalizeSkill,
  resolveSelectedCareerId,
} from './utils/careerLogic';
import {
  applyThemeToDocument,
  dismissLegacyMigrationForUser,
  getDefaultState,
  getLegacyMigrationOfferForUser,
  loadThemePreference,
  markLegacyMigrationClaimed,
  saveThemePreference,
  saveUserCachedState,
  type LegacyOfferSummary,
} from './utils/storage';

const OnboardingForm = lazy(() =>
  import('./components/OnboardingForm').then((m) => ({
    default: m.OnboardingForm,
  }))
);
const CareerDiscoveryView = lazy(() =>
  import('./components/CareerDiscoveryView').then((m) => ({
    default: m.CareerDiscoveryView,
  }))
);
const SkillGapView = lazy(() =>
  import('./components/SkillGapView').then((m) => ({
    default: m.SkillGapView,
  }))
);
const RoadmapView = lazy(() =>
  import('./components/RoadmapView').then((m) => ({
    default: m.RoadmapView,
  }))
);
const ProjectBuilderView = lazy(() =>
  import('./components/ProjectBuilderView').then((m) => ({
    default: m.ProjectBuilderView,
  }))
);
const OpportunitiesView = lazy(() =>
  import('./components/OpportunitiesView').then((m) => ({
    default: m.OpportunitiesView,
  }))
);
const CareerAgentView = lazy(() =>
  import('./components/CareerAgentView').then((m) => ({
    default: m.CareerAgentView,
  }))
);

function ViewLoadingFallback() {
  return (
    <div
      className="space-y-4 animate-pulse"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">Loading view content...</span>
      <div className="h-8 w-56 rounded-lg bg-slate-200 dark:bg-slate-800/80" />
      <div className="rounded-xl pp-surface border p-6 space-y-3">
        <div className="h-5 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-24 w-full rounded bg-slate-100 dark:bg-slate-800/60" />
      </div>
    </div>
  );
}

type AuthStatus = 'checking' | 'unauthenticated' | 'authenticated';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus>('checking');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemePreference());
  const [state, setState] = useState<PathPilotState>(() => getDefaultState(false));
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [legacyOffer, setLegacyOffer] = useState<LegacyOfferSummary | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const hydratedUserIdRef = useRef<string | null>(null);
  const skipNextSyncRef = useRef<boolean>(false);
  const pendingSaveRef = useRef<{
    userId: string;
    state: PathPilotState;
    theme: ThemeMode;
  } | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editModalRef = useRef<HTMLDivElement | null>(null);

  // Sync active theme to document root whenever theme changes
  useEffect(() => {
    applyThemeToDocument(theme);
    saveThemePreference(theme, authUser?.id ?? null);
  }, [theme, authUser?.id]);

  // Verify existing server session on initial page load
  useEffect(() => {
    const controller = new AbortController();

    async function verifySession() {
      try {
        const session = await fetchSessionStatusApi(controller.signal);
        if (controller.signal.aborted) return;

        if (!session.authenticated || !session.user) {
          setAuthUser(null);
          setState(getDefaultState(false));
          setAuthStatus('unauthenticated');
          return;
        }

        const userData = await fetchUserDataApi(controller.signal);
        if (controller.signal.aborted) return;

        const resolvedTheme = userData.themePreference ?? session.themePreference ?? 'dark';
        const resolvedState = userData.state ?? getDefaultState(false);

        skipNextSyncRef.current = true;
        hydratedUserIdRef.current = session.user.id;
        setAuthUser(session.user);
        setTheme(resolvedTheme);
        applyThemeToDocument(resolvedTheme);
        saveThemePreference(resolvedTheme, session.user.id);
        setState(resolvedState);
        if (userData.state) {
          saveUserCachedState(session.user.id, userData.state);
        }
        setLegacyOffer(getLegacyMigrationOfferForUser(session.user.id));
        setAuthStatus('authenticated');
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setAuthUser(null);
        setState(getDefaultState(false));
        setAuthStatus('unauthenticated');
      }
    }

    void verifySession();
    return () => controller.abort();
  }, []);

  const flushServerSync = useCallback(async (useKeepalive = false) => {
    if (syncTimerRef.current !== null) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (!pending) return;

    saveUserCachedState(pending.userId, pending.state);
    try {
      await saveUserDataApi(
        { state: pending.state, themePreference: pending.theme },
        { keepalive: useKeepalive }
      );
    } catch {
      // User cache remains safely persisted in user-namespaced localStorage
    }
  }, []);

  // Debounced per-user server & namespaced local cache persistence
  useEffect(() => {
    if (authStatus !== 'authenticated' || !authUser) return;
    if (hydratedUserIdRef.current !== authUser.id) return;

    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    saveUserCachedState(authUser.id, state);
    pendingSaveRef.current = { userId: authUser.id, state, theme };

    if (syncTimerRef.current !== null) {
      clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = setTimeout(() => {
      void flushServerSync(false);
    }, 240);
  }, [state, theme, authStatus, authUser, flushServerSync]);

  useEffect(() => {
    const handleFlush = () => {
      void flushServerSync(true);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushServerSync(true);
      }
    };
    window.addEventListener('pagehide', handleFlush);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [flushServerSync]);

  const handleChangeTheme = useCallback(
    (nextTheme: ThemeMode) => {
      setTheme(nextTheme);
      applyThemeToDocument(nextTheme);
      saveThemePreference(nextTheme, authUser?.id ?? null);

      if (authStatus === 'authenticated' && authUser) {
        if (pendingSaveRef.current && pendingSaveRef.current.userId === authUser.id) {
          pendingSaveRef.current.theme = nextTheme;
        }
        void saveUserDataApi({ themePreference: nextTheme }).catch(() => {
          // Non-fatal fallback; theme preference is stored locally too
        });
      }
    },
    [authStatus, authUser]
  );

  const handleAuthenticated = useCallback((payload: AuthResponsePayload) => {
    clearAiResponseCache();
    setSessionNotice(null);

    const nextTheme = payload.themePreference ?? 'dark';
    const nextState = payload.state ?? getDefaultState(false);

    skipNextSyncRef.current = true;
    hydratedUserIdRef.current = payload.user.id;
    pendingSaveRef.current = null;
    if (syncTimerRef.current !== null) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }

    setTheme(nextTheme);
    applyThemeToDocument(nextTheme);
    saveThemePreference(nextTheme, payload.user.id);
    if (payload.state) {
      saveUserCachedState(payload.user.id, payload.state);
    }

    setAuthUser(payload.user);
    setState(nextState);
    setActiveView('dashboard');
    setEditProfileOpen(false);
    setMobileMenuOpen(false);
    setLogoutModalOpen(false);
    setLegacyOffer(getLegacyMigrationOfferForUser(payload.user.id));
    setAuthStatus('authenticated');
  }, []);

  const handleConfirmLogout = useCallback(async () => {
    await flushServerSync(false);
    try {
      await logoutApi();
    } catch {
      // Clear local session view cleanly regardless
    }

    clearAiResponseCache();
    hydratedUserIdRef.current = null;
    pendingSaveRef.current = null;
    if (syncTimerRef.current !== null) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }

    setAuthUser(null);
    setState(getDefaultState(false));
    setLegacyOffer(null);
    setLogoutModalOpen(false);
    setEditProfileOpen(false);
    setMobileMenuOpen(false);
    setActiveView('dashboard');
    setSessionNotice('You have signed out safely.');
    setAuthStatus('unauthenticated');

    if (typeof window !== 'undefined' && window.history?.replaceState) {
      window.history.replaceState(null, '', '/');
    }
  }, [flushServerSync]);

  const handleImportLegacyData = useCallback(async () => {
    if (!authUser || !legacyOffer) return;
    const response = await migrateLegacyDataApi(legacyOffer.state);
    markLegacyMigrationClaimed(authUser.id);

    skipNextSyncRef.current = true;
    const importedState = response.state ?? legacyOffer.state;
    setState(importedState);
    saveUserCachedState(authUser.id, importedState);
    setLegacyOffer(null);
  }, [authUser, legacyOffer]);

  const handleDismissLegacyData = useCallback(() => {
    if (authUser) {
      dismissLegacyMigrationForUser(authUser.id);
    }
    setLegacyOffer(null);
  }, [authUser]);

  const closeEditProfile = useCallback(() => setEditProfileOpen(false), []);
  useDialogFocusTrap(editProfileOpen, editModalRef, closeEditProfile);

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

  const readinessEvidence = useMemo(() => {
    if (!state.profile || !activeCareer) return null;
    return analyzeCareerReadinessEvidence({
      studentSkills: state.profile.skills,
      requiredSkills: activeCareer.requiredSkills,
      projects: state.projects,
      projectStatuses: state.projectStatuses,
      roadmap: state.roadmap,
    });
  }, [
    state.profile,
    activeCareer,
    state.projects,
    state.projectStatuses,
    state.roadmap,
  ]);

  const progressSummary = useMemo(() => {
    return calculateDashboardProgress({
      roadmap: state.roadmap,
      completedTaskIds: state.completedTaskIds,
      weeklyGoals: state.weeklyGoals,
      projects: state.projects,
      projectStatuses: state.projectStatuses,
      readinessPercent:
        readinessEvidence?.transparentScorePercent ??
        skillGap?.readinessPercent ??
        0,
    });
  }, [
    state.roadmap,
    state.completedTaskIds,
    state.weeklyGoals,
    state.projects,
    state.projectStatuses,
    readinessEvidence,
    skillGap,
  ]);

  const nextAction = useMemo(() => {
    if (!state.profile) return null;
    return computePersonalizedNextAction({
      profile: state.profile,
      activeCareer,
      readinessEvidence,
      roadmap: state.roadmap,
      completedTaskIds: state.completedTaskIds,
      projects: state.projects,
      projectStatuses: state.projectStatuses,
      projectEvidence: state.projectEvidence,
      weeklyGoals: state.weeklyGoals,
      opportunities: [...state.customOpportunities, ...SEED_OPPORTUNITIES],
      opportunityStatuses: state.opportunityStatuses,
    });
  }, [
    state.profile,
    activeCareer,
    readinessEvidence,
    state.roadmap,
    state.completedTaskIds,
    state.projects,
    state.projectStatuses,
    state.projectEvidence,
    state.weeklyGoals,
    state.customOpportunities,
    state.opportunityStatuses,
  ]);

  const savedOpportunitiesCount = useMemo(() => {
    let count = 0;
    for (const status of Object.values(state.opportunityStatuses)) {
      if (status && status !== 'none') count += 1;
    }
    return count;
  }, [state.opportunityStatuses]);

  const handleSaveProfile = useCallback((updatedProfile: StudentProfile) => {
    setState((prev) => ({
      ...prev,
      profile: updatedProfile,
    }));
    setEditProfileOpen(false);
  }, []);

  const handleCareersDiscovered = useCallback((careers: CareerPath[]) => {
    const safeCareers = normalizeCareerPaths(careers);
    if (safeCareers.length === 0) return;

    setState((prev) => ({
      ...prev,
      discoveredCareers: safeCareers,
      selectedCareerId: resolveSelectedCareerId(
        safeCareers,
        prev.selectedCareerId
      ),
    }));
  }, []);

  const handleSelectCareer = useCallback((careerId: string) => {
    setState((prev) => {
      if (prev.selectedCareerId === careerId) return prev;
      return {
        ...prev,
        selectedCareerId: careerId,
      };
    });
  }, []);

  const handleAddLearnedSkill = useCallback((skill: string) => {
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
  }, []);

  const handleRoadmapGenerated = useCallback((roadmap: LearningRoadmap) => {
    const safeRoadmap = normalizeLearningRoadmap(roadmap);
    if (!safeRoadmap) return;
    setState((prev) => ({
      ...prev,
      roadmap: safeRoadmap,
      completedTaskIds: [],
    }));
  }, []);

  const handleToggleTask = useCallback((taskId: string) => {
    setState((prev) => {
      const exists = prev.completedTaskIds.includes(taskId);
      return {
        ...prev,
        completedTaskIds: exists
          ? prev.completedTaskIds.filter((id) => id !== taskId)
          : [...prev.completedTaskIds, taskId],
      };
    });
  }, []);

  const handleProjectsGenerated = useCallback(
    (projects: CareerProject[], careerTitle: string) => {
      const safeProjects = normalizeCareerProjects(projects);
      if (safeProjects.length === 0) return;
      setState((prev) => ({
        ...prev,
        projects: safeProjects,
        projectsCareerTitle: careerTitle,
      }));
    },
    []
  );

  const handleResetAccountProgress = useCallback(() => {
    clearAiResponseCache();
    const freshState = getDefaultState(false);
    setState(freshState);
    if (authUser) {
      saveUserCachedState(authUser.id, freshState);
      void saveUserDataApi({ state: freshState, themePreference: theme }).catch(
        () => {}
      );
    }
    setEditProfileOpen(false);
    setActiveView('dashboard');
  }, [authUser, theme]);

  const handleUpdateProjectStatus = useCallback(
    (projectId: string, status: ProjectStatus) => {
      setState((prev) => {
        if (prev.projectStatuses[projectId] === status) return prev;
        return {
          ...prev,
          projectStatuses: {
            ...prev.projectStatuses,
            [projectId]: status,
          },
        };
      });
    },
    []
  );

  const handleSaveProjectEvidence = useCallback(
    (projectId: string, evidence: ProjectEvidence | null) => {
      setState((prev) => {
        const nextEvidence = { ...prev.projectEvidence };
        if (
          !evidence ||
          (!evidence.repoUrl && !evidence.demoUrl && !evidence.notes.trim())
        ) {
          delete nextEvidence[projectId];
        } else {
          nextEvidence[projectId] = evidence;
        }
        return {
          ...prev,
          projectEvidence: nextEvidence,
        };
      });
    },
    []
  );

  const handleToggleWeeklyGoal = useCallback((goalId: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.map((g) =>
        g.id === goalId ? { ...g, completed: !g.completed } : g
      ),
    }));
  }, []);

  const handleAddWeeklyGoal = useCallback(
    (title: string, targetHours: number) => {
      const safeTitle = title.trim().slice(0, 200);
      if (!safeTitle) return;
      const safeHours =
        typeof targetHours === 'number' && Number.isFinite(targetHours)
          ? Math.max(1, Math.min(168, Math.round(targetHours)))
          : 2;

      setState((prev) => ({
        ...prev,
        weeklyGoals: [
          {
            id: createUniqueId('goal'),
            title: safeTitle,
            targetHours: safeHours,
            completed: false,
            createdAt: new Date().toISOString(),
          },
          ...prev.weeklyGoals,
        ].slice(0, 100),
      }));
    },
    []
  );

  const handleGenerateSemesterGoals = useCallback(() => {
    setState((prev) => {
      if (!prev.profile) return prev;
      const currentCareer = prev.selectedCareerId
        ? prev.discoveredCareers.find((c) => c.id === prev.selectedCareerId) ??
          null
        : null;
      const currentGap = currentCareer
        ? analyzeSkillGap(prev.profile.skills, currentCareer.requiredSkills)
        : null;
      const generated = generateSemesterWeeklyGoals({
        profile: prev.profile,
        activeCareer: currentCareer,
        skillGap: currentGap,
      });
      return {
        ...prev,
        weeklyGoals: generated,
      };
    });
  }, []);

  const handleDeleteWeeklyGoal = useCallback((goalId: string) => {
    setState((prev) => ({
      ...prev,
      weeklyGoals: prev.weeklyGoals.filter((g) => g.id !== goalId),
    }));
  }, []);

  const handleUpdateOpportunityStatus = useCallback(
    (id: string, status: OpportunityTrackingStatus) => {
      setState((prev) => {
        if (prev.opportunityStatuses[id] === status) return prev;
        return {
          ...prev,
          opportunityStatuses: {
            ...prev.opportunityStatuses,
            [id]: status,
          },
        };
      });
    },
    []
  );

  const handleAddCustomOpportunity = useCallback((opp: Opportunity) => {
    setState((prev) => ({
      ...prev,
      customOpportunities: [opp, ...prev.customOpportunities],
      opportunityStatuses: {
        ...prev.opportunityStatuses,
        [opp.id]: 'saved',
      },
    }));
  }, []);

  const handleAddChatMessages = useCallback((newMessages: ChatMessage[]) => {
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
      chatMessages: [...prev.chatMessages, ...valid].slice(-100),
    }));
  }, []);

  const handleClearChat = useCallback(() => {
    setState((prev) =>
      prev.chatMessages.length === 0 ? prev : { ...prev, chatMessages: [] }
    );
  }, []);

  const openEditProfile = useCallback(() => setEditProfileOpen(true), []);
  const openMobileMenu = useCallback(() => setMobileMenuOpen(true), []);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);
  const openLogoutModal = useCallback(() => setLogoutModalOpen(true), []);
  const closeLogoutModal = useCallback(() => setLogoutModalOpen(false), []);

  // 1. Session verification screen (prevents protected UI flash while checking cookies)
  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border pp-surface p-8 max-w-sm w-full text-center space-y-3 shadow-lg"
        >
          <div className="w-10 h-10 mx-auto rounded-lg bg-gradient-to-br from-violet-600 to-indigo-700 flex items-center justify-center animate-pulse">
            <Compass className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold pp-text-primary">
            Verifying PathPilot AI session...
          </p>
          <p className="text-xs pp-text-muted">
            Loading your private student workspace.
          </p>
        </div>
      </div>
    );
  }

  // 2. Authentication gate (Login / Registration)
  if (authStatus !== 'authenticated' || !authUser) {
    return (
      <AuthView
        theme={theme}
        onChangeTheme={handleChangeTheme}
        onAuthenticated={handleAuthenticated}
        sessionNotice={sessionNotice}
      />
    );
  }

  // 3. Authenticated Onboarding gate if this user's profile has not been set up yet
  if (!state.profile) {
    return (
      <div className="min-h-screen relative overflow-x-hidden">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.12),_transparent_55%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.18),_transparent_55%)]"
          aria-hidden="true"
        />

        <header className="sticky top-0 z-30 pp-header backdrop-blur-md border-b px-4 sm:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-700 flex items-center justify-center border border-violet-400/30 shrink-0">
              <Compass className="w-4 h-4 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <span className="font-display font-bold text-sm sm:text-base tracking-tight pp-text-primary block truncate">
                PathPilot AI
              </span>
              <span className="text-[11px] pp-text-muted hidden sm:block truncate">
                Signed in as {authUser.email}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle
              theme={theme}
              onChangeTheme={handleChangeTheme}
              compactOnMobile
            />
            <button
              type="button"
              onClick={openLogoutModal}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border pp-btn-secondary inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <main className="relative max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
          {legacyOffer && (
            <LegacyMigrationBanner
              offer={legacyOffer}
              onImport={handleImportLegacyData}
              onDismiss={handleDismissLegacyData}
            />
          )}

          <div className="rounded-2xl border pp-surface p-5 sm:p-7 shadow-xl">
            <Suspense fallback={<ViewLoadingFallback />}>
              <OnboardingForm
                mode="onboarding"
                defaultFullName={authUser.fullName}
                onSave={handleSaveProfile}
              />
            </Suspense>
          </div>
        </main>

        <LogoutConfirmModal
          isOpen={logoutModalOpen}
          userEmail={authUser.email}
          onCancel={closeLogoutModal}
          onConfirm={handleConfirmLogout}
        />
      </div>
    );
  }

  const currentNavLabel =
    NAV_ITEMS.find((n) => n.id === activeView)?.label ?? 'Overview';

  return (
    <div className="min-h-screen flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-violet-600 focus:text-white focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>

      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        profile={state.profile}
        accountEmail={authUser.email}
        activeCareerTitle={activeCareer?.title ?? null}
        onOpenEditProfile={openEditProfile}
        onRequestLogout={openLogoutModal}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={closeMobileMenu}
      />

      <div
        aria-hidden={
          editProfileOpen || mobileMenuOpen || logoutModalOpen ? true : undefined
        }
        className="flex-1 min-w-0 flex flex-col relative"
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.09),_transparent_65%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(124,58,237,0.12),_transparent_65%)]"
          aria-hidden="true"
        />

        {/* Top Bar */}
        <header className="sticky top-0 z-30 pp-header backdrop-blur-md border-b px-4 sm:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={openMobileMenu}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
              className="lg:hidden p-2 -ml-2 rounded-lg pp-text-secondary hover:bg-slate-200/70 dark:hover:bg-slate-800/70 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm truncate">
              <span className="pp-text-muted hidden sm:inline">
                PathPilot AI
              </span>
              <span className="pp-text-muted hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold pp-text-primary truncate" aria-current="page">
                {currentNavLabel}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle
              theme={theme}
              onChangeTheme={handleChangeTheme}
              compactOnMobile
            />
            <button
              type="button"
              onClick={openEditProfile}
              aria-label="Edit Profile"
              className="px-2.5 sm:px-3.5 py-1.5 text-xs font-medium rounded-lg border pp-btn-secondary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5 text-violet-700 dark:text-violet-300" aria-hidden="true" />
              <span className="hidden sm:inline">Edit Profile</span>
            </button>
            <button
              type="button"
              onClick={openLogoutModal}
              aria-label="Logout"
              className="px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border pp-btn-secondary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="relative flex-1 px-4 sm:px-8 py-6 max-w-6xl w-full mx-auto focus:outline-none space-y-5"
        >
          {legacyOffer && (
            <LegacyMigrationBanner
              offer={legacyOffer}
              onImport={handleImportLegacyData}
              onDismiss={handleDismissLegacyData}
            />
          )}

          <div key={activeView} className="animate-view-enter">
            {activeView === 'dashboard' && (
              <DashboardView
                profile={state.profile}
                activeCareer={activeCareer}
                skillGap={skillGap}
                readinessEvidence={readinessEvidence}
                nextAction={nextAction}
                progress={progressSummary}
                weeklyGoals={state.weeklyGoals}
                savedOpportunitiesCount={savedOpportunitiesCount}
                onToggleWeeklyGoal={handleToggleWeeklyGoal}
                onAddWeeklyGoal={handleAddWeeklyGoal}
                onGenerateSemesterGoals={handleGenerateSemesterGoals}
                onDeleteWeeklyGoal={handleDeleteWeeklyGoal}
                onNavigate={setActiveView}
              />
            )}

            {activeView !== 'dashboard' && (
              <Suspense fallback={<ViewLoadingFallback />}>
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
                    readinessEvidence={readinessEvidence}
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
                    projectEvidence={state.projectEvidence}
                    onProjectsGenerated={handleProjectsGenerated}
                    onUpdateProjectStatus={handleUpdateProjectStatus}
                    onSaveProjectEvidence={handleSaveProjectEvidence}
                  />
                )}

                {activeView === 'opportunities' && (
                  <OpportunitiesView
                    profile={state.profile}
                    demonstratedSkills={readinessEvidence?.demonstratedSkills ?? []}
                    customOpportunities={state.customOpportunities}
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
              </Suspense>
            )}
          </div>
        </main>
      </div>

      {/* Edit Profile Modal */}
      {editProfileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          style={{ backgroundColor: 'var(--pp-overlay)' }}
        >
          <div
            ref={editModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-heading"
            tabIndex={-1}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border pp-surface p-6 sm:p-8 shadow-2xl space-y-5 focus:outline-none"
          >
            <div className="flex items-center justify-between pb-4 border-b pp-divider">
              <h2
                id="edit-profile-heading"
                className="text-lg font-bold pp-text-primary"
              >
                Edit Student Profile
              </h2>
              <button
                type="button"
                onClick={closeEditProfile}
                aria-label="Close edit profile modal"
                className="p-2 rounded-lg pp-text-muted hover:text-[var(--pp-text-primary)] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <Suspense fallback={<ViewLoadingFallback />}>
              <OnboardingForm
                mode="edit"
                initialProfile={state.profile}
                onSave={handleSaveProfile}
                onCancel={closeEditProfile}
                onResetDemo={handleResetAccountProgress}
              />
            </Suspense>
          </div>
        </div>
      )}

      <LogoutConfirmModal
        isOpen={logoutModalOpen}
        userEmail={authUser.email}
        onCancel={closeLogoutModal}
        onConfirm={handleConfirmLogout}
      />
    </div>
  );
}
