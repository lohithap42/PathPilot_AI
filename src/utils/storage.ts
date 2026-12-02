import { INITIAL_WEEKLY_GOALS, SAMPLE_FIRST_YEAR_PROFILE } from '../data/opportunities';
import type { PathPilotState } from '../types';

export const STORAGE_KEY = 'pathpilot_state_v1';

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
    weeklyGoals: INITIAL_WEEKLY_GOALS.map((g) => ({ ...g })),
    opportunityStatuses: {},
    customOpportunities: [],
    chatMessages: [],
  };
}

export function isAutostartRequested(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export function sanitizePersistedState(
  raw: string | null,
  autostart = false
): PathPilotState {
  const fallback = getDefaultState(autostart);
  if (!raw) return fallback;

  try {
    const parsed = JSON.parse(raw) as Partial<PathPilotState>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const rawProfile =
      parsed.profile ?? (autostart ? { ...SAMPLE_FIRST_YEAR_PROFILE } : null);
    const profile =
      rawProfile && typeof rawProfile === 'object'
        ? {
            ...rawProfile,
            name: typeof rawProfile.name === 'string' ? rawProfile.name : 'Student',
            educationLevel:
              typeof rawProfile.educationLevel === 'string'
                ? rawProfile.educationLevel
                : 'Undergraduate (Bachelor)',
            degree: typeof rawProfile.degree === 'string' ? rawProfile.degree : '',
            branch: typeof rawProfile.branch === 'string' ? rawProfile.branch : '',
            year: typeof rawProfile.year === 'string' ? rawProfile.year : '',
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
                : new Date().toISOString(),
          }
        : null;

    const discoveredCareers = Array.isArray(parsed.discoveredCareers)
      ? parsed.discoveredCareers
          .filter(
            (c) =>
              Boolean(c) &&
              typeof c.id === 'string' &&
              typeof c.title === 'string' &&
              Array.isArray(c.requiredSkills)
          )
          .map((c) => ({
            ...c,
            entryRoles: Array.isArray(c.entryRoles) ? c.entryRoles : [],
            requiredSkills: c.requiredSkills.filter(
              (s): s is string => typeof s === 'string'
            ),
          }))
      : [];

    const roadmap =
      parsed.roadmap &&
      typeof parsed.roadmap === 'object' &&
      Array.isArray(parsed.roadmap.weeks)
        ? {
            ...parsed.roadmap,
            careerTitle:
              typeof parsed.roadmap.careerTitle === 'string'
                ? parsed.roadmap.careerTitle
                : '',
            overview:
              typeof parsed.roadmap.overview === 'string'
                ? parsed.roadmap.overview
                : '',
            weeks: parsed.roadmap.weeks
              .filter((w) => Boolean(w && typeof w === 'object'))
              .map((w) => ({
                ...w,
                topics: Array.isArray(w.topics) ? w.topics : [],
                dailyTasks: Array.isArray(w.dailyTasks) ? w.dailyTasks : [],
              })),
          }
        : null;

    const chatMessages = Array.isArray(parsed.chatMessages)
      ? parsed.chatMessages.filter(
          (m) =>
            Boolean(m) &&
            typeof m === 'object' &&
            typeof m.id === 'string' &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string'
        )
      : [];

    return {
      profile,
      discoveredCareers,
      selectedCareerId:
        typeof parsed.selectedCareerId === 'string'
          ? parsed.selectedCareerId
          : null,
      roadmap,
      completedTaskIds: Array.isArray(parsed.completedTaskIds)
        ? parsed.completedTaskIds.filter((id): id is string => typeof id === 'string')
        : [],
      projects: Array.isArray(parsed.projects)
        ? parsed.projects
            .filter((p) => Boolean(p && typeof p.id === 'string' && typeof p.title === 'string'))
            .map((p) => ({
              ...p,
              skillsApplied: Array.isArray(p.skillsApplied) ? p.skillsApplied : [],
              deliverables: Array.isArray(p.deliverables) ? p.deliverables : [],
            }))
        : [],
      projectsCareerTitle:
        typeof parsed.projectsCareerTitle === 'string'
          ? parsed.projectsCareerTitle
          : null,
      projectStatuses:
        parsed.projectStatuses && typeof parsed.projectStatuses === 'object'
          ? parsed.projectStatuses
          : {},
      weeklyGoals:
        Array.isArray(parsed.weeklyGoals) && parsed.weeklyGoals.length > 0
          ? parsed.weeklyGoals.filter(
              (g) => Boolean(g && typeof g.id === 'string' && typeof g.title === 'string')
            )
          : INITIAL_WEEKLY_GOALS.map((g) => ({ ...g })),
      opportunityStatuses:
        parsed.opportunityStatuses &&
        typeof parsed.opportunityStatuses === 'object'
          ? parsed.opportunityStatuses
          : {},
      customOpportunities: Array.isArray(parsed.customOpportunities)
        ? parsed.customOpportunities.filter(
            (o) => Boolean(o && typeof o.id === 'string' && typeof o.title === 'string')
          )
        : [],
      chatMessages,
    };
  } catch {
    return fallback;
  }
}

export function loadPersistedState(): PathPilotState {
  const autostart = isAutostartRequested();
  const fallback = getDefaultState(autostart);

  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return sanitizePersistedState(raw, autostart);
  } catch {
    return fallback;
  }
}

export function savePersistedState(state: PathPilotState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearPersistedState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage access errors cleanly
  }
}
