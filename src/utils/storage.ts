import type {
  ChatMessage,
  Opportunity,
  OpportunityTrackingStatus,
  PathPilotState,
  ProjectEvidence,
  ProjectStatus,
  StudentProfile,
  ThemeMode,
  WeeklyGoal,
} from '../types';
import {
  isEducationLevel,
  isOpportunityCategory,
  isOpportunityTrackingStatus,
  isPlainRecord,
  isProjectStatus,
  normalizeCareerPaths,
  normalizeCareerProjects,
  normalizeLearningRoadmap,
  sanitizeSafeExternalUrl,
} from './careerLogic.ts';

export const SAMPLE_FIRST_YEAR_PROFILE: StudentProfile = {
  name: 'Aarav Sharma',
  educationLevel: 'Undergraduate (Bachelor)',
  degree: 'B.Tech',
  branch: 'Computer Science & Engineering',
  year: '1st Year',
  semester: 'Semester 2',
  careerGoal: 'Full-Stack Software Engineer',
  interests: ['Web Development', 'Cloud Computing', 'Open Source'],
  skills: ['Python', 'HTML', 'CSS', 'Git'],
  updatedAt: new Date().toISOString(),
};

export const INITIAL_WEEKLY_GOALS: WeeklyGoal[] = [
  {
    id: 'goal-seed-1',
    title: 'Complete 2 core DSA practice problems',
    targetHours: 3,
    completed: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'goal-seed-2',
    title: 'Build and push 1 small feature to GitHub',
    targetHours: 4,
    completed: false,
    createdAt: new Date().toISOString(),
  },
];

export const STORAGE_KEY = 'pathpilot_state_v1';
export const USER_STATE_KEY_PREFIX = 'pathpilot_state_v2:';
export const ACTIVE_THEME_KEY = 'pathpilot_active_theme_v1';
export const USER_THEME_KEY_PREFIX = 'pathpilot_theme_v1:';
export const LEGACY_CLAIMED_BY_KEY = 'pathpilot_legacy_claimed_by_v1';
export const LEGACY_DISMISSED_KEY_PREFIX = 'pathpilot_legacy_dismissed_v1:';

export function getUserStorageKey(userId: string): string {
  return `${USER_STATE_KEY_PREFIX}${userId.trim()}`;
}

export function getUserThemeKey(userId: string): string {
  return `${USER_THEME_KEY_PREFIX}${userId.trim()}`;
}

export function getDefaultState(autostart = false): PathPilotState {
  return {
    profile: autostart ? { ...SAMPLE_FIRST_YEAR_PROFILE } : null,
    discoveredCareers: [],
    selectedCareerId: null,
    roadmap: null,
    completedTaskIds: [],
    projects: [],
    projectsCareerTitle: null,
    projectStatuses: {},
    projectEvidence: {},
    weeklyGoals: INITIAL_WEEKLY_GOALS.map((g) => ({ ...g })),
    opportunityStatuses: {},
    customOpportunities: [],
    chatMessages: [],
  };
}

export function isAutostartRequested(): boolean {
  if (typeof window === 'undefined' || !window.location) return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function sanitizeProfileRecord(rawProfile: Record<string, unknown>, fallbackIso: string): StudentProfile {
  const semester =
    typeof rawProfile.semester === 'string' && rawProfile.semester.trim()
      ? rawProfile.semester.trim().slice(0, 40)
      : undefined;

  return {
    name:
      typeof rawProfile.name === 'string' && rawProfile.name.trim()
        ? rawProfile.name
        : 'Student',
    educationLevel: isEducationLevel(rawProfile.educationLevel)
      ? rawProfile.educationLevel
      : 'Undergraduate (Bachelor)',
    degree: typeof rawProfile.degree === 'string' ? rawProfile.degree : '',
    branch: typeof rawProfile.branch === 'string' ? rawProfile.branch : '',
    year: typeof rawProfile.year === 'string' ? rawProfile.year : '',
    ...(semester ? { semester } : {}),
    careerGoal:
      typeof rawProfile.careerGoal === 'string' ? rawProfile.careerGoal : '',
    interests: Array.isArray(rawProfile.interests)
      ? rawProfile.interests.filter((x): x is string => typeof x === 'string')
      : [],
    skills: Array.isArray(rawProfile.skills)
      ? rawProfile.skills.filter((x): x is string => typeof x === 'string')
      : [],
    updatedAt:
      typeof rawProfile.updatedAt === 'string'
        ? rawProfile.updatedAt
        : fallbackIso,
  };
}

export function sanitizePersistedState(
  raw: string | null,
  autostart = false
): PathPilotState {
  const fallback = getDefaultState(autostart);
  if (typeof raw !== 'string' || !raw.trim()) return fallback;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return fallback;

    let cachedNowIso: string | null = null;
    const getFallbackIso = () => {
      if (!cachedNowIso) cachedNowIso = new Date().toISOString();
      return cachedNowIso;
    };

    const rawProfile =
      parsed.profile ?? (autostart ? { ...SAMPLE_FIRST_YEAR_PROFILE } : null);
    const profile: StudentProfile | null = isPlainRecord(rawProfile)
      ? sanitizeProfileRecord(rawProfile, getFallbackIso())
      : autostart && parsed.profile !== null
        ? { ...SAMPLE_FIRST_YEAR_PROFILE }
        : null;

    const discoveredCareers = normalizeCareerPaths(parsed.discoveredCareers);
    const roadmap = normalizeLearningRoadmap(parsed.roadmap);
    const projects = normalizeCareerProjects(parsed.projects);

    const projectStatuses: Record<string, ProjectStatus> = {};
    if (isPlainRecord(parsed.projectStatuses)) {
      for (const [key, val] of Object.entries(parsed.projectStatuses)) {
        if (isProjectStatus(val)) {
          projectStatuses[key] = val;
        }
      }
    }

    const projectEvidence: Record<string, ProjectEvidence> = {};
    if (isPlainRecord(parsed.projectEvidence)) {
      for (const [key, rawEv] of Object.entries(parsed.projectEvidence)) {
        if (!key.trim() || !isPlainRecord(rawEv)) continue;
        const repoUrl = sanitizeSafeExternalUrl(rawEv.repoUrl);
        const demoUrl = sanitizeSafeExternalUrl(rawEv.demoUrl);
        const notes =
          typeof rawEv.notes === 'string' ? rawEv.notes.slice(0, 600) : '';
        if (!repoUrl && !demoUrl && !notes.trim()) continue;
        projectEvidence[key] = {
          ...(repoUrl ? { repoUrl } : {}),
          ...(demoUrl ? { demoUrl } : {}),
          notes,
          updatedAt:
            typeof rawEv.updatedAt === 'string' && rawEv.updatedAt.trim()
              ? rawEv.updatedAt
              : getFallbackIso(),
        };
      }
    }

    const opportunityStatuses: Record<string, OpportunityTrackingStatus> = {};
    if (isPlainRecord(parsed.opportunityStatuses)) {
      for (const [key, val] of Object.entries(parsed.opportunityStatuses)) {
        if (isOpportunityTrackingStatus(val)) {
          opportunityStatuses[key] = val;
        }
      }
    }

    const rawGoals = Array.isArray(parsed.weeklyGoals) ? parsed.weeklyGoals : null;
    const sanitizedGoals: WeeklyGoal[] = [];
    if (rawGoals) {
      for (const item of rawGoals.slice(0, 100)) {
        if (
          !isPlainRecord(item) ||
          typeof item.id !== 'string' ||
          item.id.trim().length === 0 ||
          typeof item.title !== 'string' ||
          item.title.trim().length === 0
        ) {
          continue;
        }
        const semesterContext =
          typeof item.semesterContext === 'string' && item.semesterContext.trim()
            ? item.semesterContext.trim().slice(0, 60)
            : undefined;
        sanitizedGoals.push({
          id: item.id,
          title: item.title.slice(0, 200),
          targetHours:
            typeof item.targetHours === 'number' &&
            Number.isFinite(item.targetHours) &&
            item.targetHours > 0
              ? Math.min(168, item.targetHours)
              : 1,
          completed: Boolean(item.completed),
          createdAt:
            typeof item.createdAt === 'string'
              ? item.createdAt
              : getFallbackIso(),
          ...(semesterContext ? { semesterContext } : {}),
        });
      }
    }

    const shouldUseDefaultGoals =
      !rawGoals || (rawGoals.length > 0 && sanitizedGoals.length === 0);

    const customOpportunities: Opportunity[] = [];
    if (Array.isArray(parsed.customOpportunities)) {
      for (const item of parsed.customOpportunities.slice(0, 100)) {
        if (
          !isPlainRecord(item) ||
          typeof item.id !== 'string' ||
          item.id.trim().length === 0 ||
          typeof item.title !== 'string' ||
          item.title.trim().length === 0
        ) {
          continue;
        }
        const safeUrl = sanitizeSafeExternalUrl(item.url);
        customOpportunities.push({
          id: item.id,
          title: item.title.slice(0, 200),
          organization:
            typeof item.organization === 'string'
              ? item.organization.slice(0, 160)
              : 'Custom',
          category: isOpportunityCategory(item.category)
            ? item.category
            : 'Hackathon',
          verification:
            item.verification === 'verified' ? 'verified' : 'sample',
          verificationNote:
            typeof item.verificationNote === 'string'
              ? item.verificationNote.slice(0, 300)
              : 'Student-added entry · Tracked in your account',
          deadlineLabel:
            typeof item.deadlineLabel === 'string'
              ? item.deadlineLabel.slice(0, 120)
              : 'Upcoming',
          eligibility:
            typeof item.eligibility === 'string'
              ? item.eligibility.slice(0, 240)
              : 'Check official listing',
          description:
            typeof item.description === 'string'
              ? item.description.slice(0, 600)
              : '',
          ...(safeUrl ? { url: safeUrl } : {}),
          tags: Array.isArray(item.tags)
            ? item.tags
                .filter((t): t is string => typeof t === 'string')
                .slice(0, 15)
            : [],
          isCustom: Boolean(item.isCustom ?? true),
        });
      }
    }

    const chatMessages: ChatMessage[] = [];
    if (Array.isArray(parsed.chatMessages)) {
      for (const item of parsed.chatMessages.slice(-100)) {
        if (
          !isPlainRecord(item) ||
          typeof item.id !== 'string' ||
          item.id.trim().length === 0 ||
          (item.role !== 'user' && item.role !== 'assistant') ||
          typeof item.content !== 'string'
        ) {
          continue;
        }
        chatMessages.push({
          id: item.id,
          role: item.role,
          content: item.content.slice(0, 8000),
          timestamp:
            typeof item.timestamp === 'string'
              ? item.timestamp
              : getFallbackIso(),
        });
      }
    }

    const completedTaskIds: string[] = [];
    if (Array.isArray(parsed.completedTaskIds)) {
      const seenTaskIds = new Set<string>();
      for (const id of parsed.completedTaskIds) {
        if (typeof id === 'string' && id.trim() && !seenTaskIds.has(id)) {
          seenTaskIds.add(id);
          completedTaskIds.push(id);
        }
      }
    }

    return {
      profile,
      discoveredCareers,
      selectedCareerId:
        typeof parsed.selectedCareerId === 'string'
          ? parsed.selectedCareerId
          : null,
      roadmap,
      completedTaskIds,
      projects,
      projectsCareerTitle:
        typeof parsed.projectsCareerTitle === 'string'
          ? parsed.projectsCareerTitle
          : null,
      projectStatuses,
      projectEvidence,
      weeklyGoals: shouldUseDefaultGoals
        ? INITIAL_WEEKLY_GOALS.map((g) => ({ ...g }))
        : sanitizedGoals,
      opportunityStatuses,
      customOpportunities,
      chatMessages,
    };
  } catch {
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Legacy LocalStorage Detection & Safe Deduplicating Merge
// ---------------------------------------------------------------------------

export function isMeaningfulPathPilotState(state: PathPilotState): boolean {
  return Boolean(
    state.profile !== null ||
      state.discoveredCareers.length > 0 ||
      state.roadmap !== null ||
      state.projects.length > 0 ||
      state.customOpportunities.length > 0 ||
      state.chatMessages.length > 0 ||
      state.completedTaskIds.length > 0 ||
      Object.keys(state.projectStatuses).length > 0 ||
      Object.keys(state.projectEvidence).length > 0 ||
      Object.keys(state.opportunityStatuses).length > 0
  );
}

export interface LegacyOfferSummary {
  state: PathPilotState;
  hasProfile: boolean;
  careerCount: number;
  projectCount: number;
  goalCount: number;
  messageCount: number;
}

export function getLegacyMigrationOfferForUser(
  userId: string
): LegacyOfferSummary | null {
  if (!userId.trim() || typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  try {
    const claimedBy = window.localStorage.getItem(LEGACY_CLAIMED_BY_KEY);
    if (claimedBy) {
      return null;
    }
    const dismissed = window.localStorage.getItem(
      `${LEGACY_DISMISSED_KEY_PREFIX}${userId.trim()}`
    );
    if (dismissed === 'dismissed') {
      return null;
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw || !raw.trim()) return null;

    const sanitized = sanitizePersistedState(raw, false);
    if (!isMeaningfulPathPilotState(sanitized)) return null;

    return {
      state: sanitized,
      hasProfile: sanitized.profile !== null,
      careerCount: sanitized.discoveredCareers.length,
      projectCount: sanitized.projects.length,
      goalCount: sanitized.weeklyGoals.length,
      messageCount: sanitized.chatMessages.length,
    };
  } catch {
    return null;
  }
}

export function markLegacyMigrationClaimed(userId: string): void {
  if (!userId.trim() || typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    // Intentionally keep STORAGE_KEY ('pathpilot_state_v1') untouched as a safe backup
    window.localStorage.setItem(LEGACY_CLAIMED_BY_KEY, userId.trim());
  } catch {
    // Ignore storage errors cleanly
  }
}

export function dismissLegacyMigrationForUser(userId: string): void {
  if (!userId.trim() || typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(
      `${LEGACY_DISMISSED_KEY_PREFIX}${userId.trim()}`,
      'dismissed'
    );
  } catch {
    // Ignore storage errors cleanly
  }
}

function mergeById<T extends { id: string }>(primary: T[], incoming: T[]): T[] {
  const seen = new Set(primary.map((item) => item.id));
  const out = [...primary];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function mergeLegacyWithUserState(
  current: PathPilotState | null,
  legacy: PathPilotState
): PathPilotState {
  if (!current) {
    return sanitizePersistedState(JSON.stringify(legacy), false);
  }

  const completedTaskIds = Array.from(
    new Set([...current.completedTaskIds, ...legacy.completedTaskIds])
  );

  return {
    profile: current.profile ?? legacy.profile,
    discoveredCareers: mergeById(
      current.discoveredCareers,
      legacy.discoveredCareers
    ).slice(0, 6),
    selectedCareerId: current.selectedCareerId ?? legacy.selectedCareerId,
    roadmap: current.roadmap ?? legacy.roadmap,
    completedTaskIds,
    projects: mergeById(current.projects, legacy.projects).slice(0, 12),
    projectsCareerTitle:
      current.projectsCareerTitle ?? legacy.projectsCareerTitle,
    projectStatuses: {
      ...legacy.projectStatuses,
      ...current.projectStatuses,
    },
    projectEvidence: {
      ...legacy.projectEvidence,
      ...current.projectEvidence,
    },
    weeklyGoals: mergeById(current.weeklyGoals, legacy.weeklyGoals).slice(0, 100),
    opportunityStatuses: {
      ...legacy.opportunityStatuses,
      ...current.opportunityStatuses,
    },
    customOpportunities: mergeById(
      current.customOpportunities,
      legacy.customOpportunities
    ).slice(0, 100),
    chatMessages: mergeById(current.chatMessages, legacy.chatMessages).slice(-100),
  };
}

// ---------------------------------------------------------------------------
// Per-User Namespaced State Cache & Legacy Storage Helpers
// ---------------------------------------------------------------------------

let lastStorageInstance: Storage | null = null;
let lastSavedSerialized: string | null = null;
let pendingState: PathPilotState | null = null;
let pendingSaveTimer: ReturnType<typeof setTimeout> | null = null;

function cancelPendingSave(): void {
  if (pendingSaveTimer !== null) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  pendingState = null;
}

export function loadPersistedState(): PathPilotState {
  const autostart = isAutostartRequested();
  const fallback = getDefaultState(autostart);

  if (typeof window === 'undefined' || !window.localStorage) return fallback;

  try {
    const storage = window.localStorage;
    const raw = storage.getItem(STORAGE_KEY);
    const sanitized = sanitizePersistedState(raw, autostart);
    if (typeof raw === 'string' && raw.length > 0) {
      lastStorageInstance = storage;
      lastSavedSerialized = raw;
    } else {
      lastStorageInstance = null;
      lastSavedSerialized = null;
    }
    return sanitized;
  } catch {
    return fallback;
  }
}

export function savePersistedState(state: PathPilotState): void {
  cancelPendingSave();
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const storage = window.localStorage;
    const serialized = JSON.stringify(state);
    if (lastStorageInstance === storage && lastSavedSerialized === serialized) {
      return;
    }
    storage.setItem(STORAGE_KEY, serialized);
    lastStorageInstance = storage;
    lastSavedSerialized = serialized;
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function scheduleSavePersistedState(
  state: PathPilotState,
  delayMs = 180
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  pendingState = state;
  if (pendingSaveTimer !== null) {
    clearTimeout(pendingSaveTimer);
  }
  pendingSaveTimer = setTimeout(() => {
    flushPersistedState();
  }, Math.max(0, delayMs));
}

export function flushPersistedState(): void {
  const stateToSave = pendingState;
  cancelPendingSave();
  if (stateToSave) {
    savePersistedState(stateToSave);
  }
}

export function clearPersistedState(): void {
  cancelPendingSave();
  lastStorageInstance = null;
  lastSavedSerialized = null;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors cleanly
  }
}

export function loadUserCachedState(userId: string): PathPilotState | null {
  if (!userId.trim() || typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(getUserStorageKey(userId));
    if (!raw || !raw.trim()) return null;
    return sanitizePersistedState(raw, false);
  } catch {
    return null;
  }
}

export function saveUserCachedState(
  userId: string,
  state: PathPilotState
): void {
  if (!userId.trim() || typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(
      getUserStorageKey(userId),
      JSON.stringify(state)
    );
  } catch {
    // Ignore quota errors cleanly
  }
}

export function clearUserCachedState(userId: string): void {
  if (!userId.trim() || typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.removeItem(getUserStorageKey(userId));
  } catch {
    // Ignore storage errors cleanly
  }
}

// ---------------------------------------------------------------------------
// Day / Night Theme Persistence & Document Synchronization
// ---------------------------------------------------------------------------

export function isValidThemeMode(val: unknown): val is ThemeMode {
  return val === 'light' || val === 'dark';
}

export function loadThemePreference(userId?: string | null): ThemeMode {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'dark';
  }
  try {
    if (userId && userId.trim()) {
      const userTheme = window.localStorage.getItem(getUserThemeKey(userId));
      if (isValidThemeMode(userTheme)) {
        return userTheme;
      }
    }
    const activeTheme = window.localStorage.getItem(ACTIVE_THEME_KEY);
    if (isValidThemeMode(activeTheme)) {
      return activeTheme;
    }
  } catch {
    // Ignore storage errors cleanly
  }
  return 'dark';
}

export function saveThemePreference(
  theme: ThemeMode,
  userId?: string | null
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ACTIVE_THEME_KEY, theme);
    if (userId && userId.trim()) {
      window.localStorage.setItem(getUserThemeKey(userId), theme);
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}