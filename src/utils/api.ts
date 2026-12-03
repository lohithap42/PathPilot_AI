import type {
  AuthUser,
  CareerPath,
  CareerProject,
  ChatMessage,
  LearningRoadmap,
  PathPilotState,
  SkillGapResult,
  StudentProfile,
  ThemeMode,
} from '../types';
import {
  isPlainRecord,
  normalizeCareerPaths,
  normalizeCareerProjects,
  normalizeLearningRoadmap,
} from './careerLogic';
import { isValidThemeMode, sanitizePersistedState } from './storage';

export interface AiRequestOptions {
  signal?: AbortSignal;
  useCache?: boolean;
  forceRefresh?: boolean;
}

export interface AuthResponsePayload {
  user: AuthUser;
  themePreference: ThemeMode;
  state: PathPilotState | null;
}

export interface SessionStatusPayload {
  authenticated: boolean;
  user: AuthUser | null;
  themePreference?: ThemeMode;
}

export interface UserDataPayload {
  state: PathPilotState | null;
  themePreference: ThemeMode;
  updatedAt: string;
}

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const MAX_CACHE_ENTRIES = 24;
const aiResponseCache = new Map<string, unknown>();
const inFlightRequests = new Map<
  string,
  {
    promise: Promise<unknown>;
    controller: AbortController;
    subscribers: number;
  }
>();

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  );
}

export function clearAiResponseCache(): void {
  aiResponseCache.clear();
}

function getCachedEntry<T>(key: string): T | undefined {
  if (!aiResponseCache.has(key)) return undefined;
  const value = aiResponseCache.get(key) as T;
  aiResponseCache.delete(key);
  aiResponseCache.set(key, value);
  return value;
}

function setCachedEntry(key: string, value: unknown): void {
  if (aiResponseCache.has(key)) {
    aiResponseCache.delete(key);
  } else if (aiResponseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = aiResponseCache.keys().next().value;
    if (oldestKey !== undefined) {
      aiResponseCache.delete(oldestKey);
    }
  }
  aiResponseCache.set(key, value);
}

function toCompactProfile(profile: StudentProfile) {
  return {
    name: profile.name,
    educationLevel: profile.educationLevel,
    degree: profile.degree,
    branch: profile.branch,
    year: profile.year,
    ...(profile.semester?.trim() ? { semester: profile.semester.trim() } : {}),
    interests: Array.isArray(profile.interests) ? profile.interests : [],
    skills: Array.isArray(profile.skills) ? profile.skills : [],
    careerGoal: profile.careerGoal,
  };
}

function buildProfileKey(profile: StudentProfile): string {
  const compact = toCompactProfile(profile);
  const normSkills = [...compact.skills]
    .map((s) => s.trim().toLowerCase())
    .sort()
    .join(',');
  const normInterests = [...compact.interests]
    .map((s) => s.trim().toLowerCase())
    .sort()
    .join(',');
  return [
    compact.educationLevel.trim().toLowerCase(),
    compact.degree.trim().toLowerCase(),
    compact.branch.trim().toLowerCase(),
    compact.year.trim().toLowerCase(),
    (compact.semester ?? '').trim().toLowerCase(),
    compact.careerGoal.trim().toLowerCase(),
    normInterests,
    normSkills,
  ].join('|');
}

function buildTargetCareerCacheKey(
  prefix: string,
  profile: StudentProfile,
  careerTitle: string,
  missingSkills: string[]
): string {
  const normalizedMissing = [...missingSkills]
    .map((s) => s.trim().toLowerCase())
    .sort()
    .join(',');
  return `${prefix}:${careerTitle.trim().toLowerCase()}|${normalizedMissing}|${buildProfileKey(profile)}`;
}

function createAbortException(): Error {
  const err = new Error('Request was cancelled.');
  err.name = 'AbortError';
  return err;
}

async function requestJson<T extends Record<string, unknown>>(
  url: string,
  options: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
    keepalive?: boolean;
  }
): Promise<T> {
  if (options.signal?.aborted) {
    throw createAbortException();
  }

  let res: Response;
  try {
    const headers: Record<string, string> = {
      'X-Requested-With': 'PathPilot-Client',
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    res = await fetch(url, {
      method: options.method,
      credentials: 'include',
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
      ...(options.keepalive ? { keepalive: true } : {}),
    });
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    throw new Error(
      'Unable to reach PathPilot AI server. Please check your connection and try again.'
    );
  }

  const rawText = await res.text();
  let data: Record<string, unknown> | null = null;
  if (rawText) {
    try {
      const parsed: unknown = JSON.parse(rawText);
      if (!isPlainRecord(parsed)) {
        throw new Error('Non-object JSON payload');
      }
      data = parsed;
    } catch {
      if (!res.ok) {
        throw new ApiError(`Request failed with status ${res.status}`, res.status);
      }
      throw new Error(
        'Server returned an unexpected non-JSON response. Please retry.'
      );
    }
  }

  if (!res.ok) {
    const serverError =
      data && typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `Request failed with status ${res.status}`;
    throw new ApiError(serverError, res.status);
  }

  if (!data) {
    throw new Error('Server returned an empty response. Please retry.');
  }

  return data as T;
}

async function postJson<T extends Record<string, unknown>>(
  url: string,
  body: unknown,
  signal?: AbortSignal
): Promise<T> {
  return requestJson<T>(url, { method: 'POST', body, signal });
}

function parseAuthUser(raw: unknown): AuthUser | null {
  if (!isPlainRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    !raw.id.trim() ||
    typeof raw.fullName !== 'string' ||
    typeof raw.email !== 'string'
  ) {
    return null;
  }
  return {
    id: raw.id,
    fullName: raw.fullName,
    email: raw.email,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

// ---------------------------------------------------------------------------
// Authentication & User Data API Calls
// ---------------------------------------------------------------------------

export async function fetchSessionStatusApi(
  signal?: AbortSignal
): Promise<SessionStatusPayload> {
  const data = await requestJson<{
    authenticated?: unknown;
    user?: unknown;
    themePreference?: unknown;
  }>('/api/auth/session', { method: 'GET', signal });

  const user = parseAuthUser(data.user);
  if (!data.authenticated || !user) {
    return { authenticated: false, user: null };
  }
  return {
    authenticated: true,
    user,
    themePreference: isValidThemeMode(data.themePreference)
      ? data.themePreference
      : 'dark',
  };
}

export async function registerApi(input: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  themePreference?: ThemeMode;
}): Promise<AuthResponsePayload> {
  const data = await postJson<{
    user?: unknown;
    themePreference?: unknown;
    state?: unknown;
  }>('/api/auth/register', input);

  const user = parseAuthUser(data.user);
  if (!user) {
    throw new Error('Account registration returned invalid user details.');
  }
  return {
    user,
    themePreference: isValidThemeMode(data.themePreference)
      ? data.themePreference
      : 'dark',
    state: null,
  };
}

export async function loginApi(input: {
  email: string;
  password: string;
}): Promise<AuthResponsePayload> {
  const data = await postJson<{
    user?: unknown;
    themePreference?: unknown;
    state?: unknown;
  }>('/api/auth/login', input);

  const user = parseAuthUser(data.user);
  if (!user) {
    throw new Error('Sign in returned invalid user details.');
  }
  const state = isPlainRecord(data.state)
    ? sanitizePersistedState(JSON.stringify(data.state), false)
    : null;

  return {
    user,
    themePreference: isValidThemeMode(data.themePreference)
      ? data.themePreference
      : 'dark',
    state,
  };
}

export async function logoutApi(): Promise<void> {
  await postJson<{ ok?: boolean }>('/api/auth/logout', {});
}

export async function fetchUserDataApi(
  signal?: AbortSignal
): Promise<UserDataPayload> {
  const data = await requestJson<{
    state?: unknown;
    themePreference?: unknown;
    updatedAt?: unknown;
  }>('/api/user/data', { method: 'GET', signal });

  const state = isPlainRecord(data.state)
    ? sanitizePersistedState(JSON.stringify(data.state), false)
    : null;

  return {
    state,
    themePreference: isValidThemeMode(data.themePreference)
      ? data.themePreference
      : 'dark',
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
  };
}

export async function saveUserDataApi(
  payload: {
    state?: PathPilotState | null;
    themePreference?: ThemeMode;
  },
  options?: { signal?: AbortSignal; keepalive?: boolean }
): Promise<UserDataPayload> {
  const data = await requestJson<{
    state?: unknown;
    themePreference?: unknown;
    updatedAt?: unknown;
  }>('/api/user/data', {
    method: 'PUT',
    body: payload,
    signal: options?.signal,
    keepalive: options?.keepalive,
  });

  const state = isPlainRecord(data.state)
    ? sanitizePersistedState(JSON.stringify(data.state), false)
    : null;

  return {
    state,
    themePreference: isValidThemeMode(data.themePreference)
      ? data.themePreference
      : 'dark',
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
  };
}

export async function migrateLegacyDataApi(
  legacyState: PathPilotState
): Promise<UserDataPayload> {
  const data = await postJson<{
    state?: unknown;
    themePreference?: unknown;
    updatedAt?: unknown;
  }>('/api/user/migrate-legacy', { legacyState });

  const state = isPlainRecord(data.state)
    ? sanitizePersistedState(JSON.stringify(data.state), false)
    : null;

  return {
    state,
    themePreference: isValidThemeMode(data.themePreference)
      ? data.themePreference
      : 'dark',
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
  };
}

// ---------------------------------------------------------------------------
// AI Request Deduplication & Endpoints
// ---------------------------------------------------------------------------

async function runDeduplicatedRequest<T>(
  cacheKey: string,
  options: AiRequestOptions | undefined,
  fetcher: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const { signal, useCache = false, forceRefresh = false } = options ?? {};

  if (signal?.aborted) {
    throw createAbortException();
  }

  if (useCache && !forceRefresh) {
    const cached = getCachedEntry<T>(cacheKey);
    if (cached !== undefined) {
      return cached;
    }
  }

  let entry = inFlightRequests.get(cacheKey);
  if (!entry) {
    const controller = new AbortController();
    const promise = fetcher(controller.signal)
      .then((result) => {
        if (useCache) {
          setCachedEntry(cacheKey, result);
        }
        return result;
      })
      .finally(() => {
        if (inFlightRequests.get(cacheKey)?.promise === promise) {
          inFlightRequests.delete(cacheKey);
        }
      });
    entry = { promise, controller, subscribers: 0 };
    inFlightRequests.set(cacheKey, entry);
  }

  entry.subscribers += 1;

  if (!signal) {
    try {
      return (await entry.promise) as T;
    } finally {
      entry.subscribers = Math.max(0, entry.subscribers - 1);
    }
  }

  return await new Promise<T>((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      entry.subscribers = Math.max(0, entry.subscribers - 1);
      if (entry.subscribers === 0) {
        entry.controller.abort();
        if (inFlightRequests.get(cacheKey) === entry) {
          inFlightRequests.delete(cacheKey);
        }
      }
      reject(createAbortException());
    };

    signal.addEventListener('abort', onAbort, { once: true });

    entry.promise.then(
      (res) => {
        signal.removeEventListener('abort', onAbort);
        if (!settled) {
          settled = true;
          entry.subscribers = Math.max(0, entry.subscribers - 1);
          resolve(res as T);
        }
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        if (!settled) {
          settled = true;
          entry.subscribers = Math.max(0, entry.subscribers - 1);
          reject(err);
        }
      }
    );
  });
}

export async function discoverCareersApi(
  profile: StudentProfile,
  options?: AiRequestOptions
): Promise<CareerPath[]> {
  if (!profile || !profile.branch?.trim() || !profile.careerGoal?.trim()) {
    throw new Error('Student profile is incomplete.');
  }

  const compactProfile = toCompactProfile(profile);
  const cacheKey = `discover:${buildProfileKey(profile)}`;

  return runDeduplicatedRequest<CareerPath[]>(
    cacheKey,
    options,
    async (signal) => {
      const data = await postJson<{ careers?: unknown }>(
        '/api/ai/discover-careers',
        { profile: compactProfile },
        signal
      );
      const careers = normalizeCareerPaths(data.careers);
      if (careers.length === 0) {
        throw new Error(
          'Gemini returned no career recommendations. Please retry.'
        );
      }
      return careers;
    }
  );
}

export async function generateRoadmapApi(
  params: {
    profile: StudentProfile;
    careerTitle: string;
    missingSkills: string[];
  },
  options?: AiRequestOptions
): Promise<LearningRoadmap> {
  if (!params?.profile || !params.careerTitle?.trim()) {
    throw new Error('Profile and target career title are required.');
  }

  const compactProfile = toCompactProfile(params.profile);
  const safeMissing = Array.isArray(params.missingSkills)
    ? params.missingSkills
    : [];
  const cacheKey = buildTargetCareerCacheKey(
    'roadmap',
    params.profile,
    params.careerTitle,
    safeMissing
  );

  return runDeduplicatedRequest<LearningRoadmap>(
    cacheKey,
    options,
    async (signal) => {
      const data = await postJson<{ roadmap?: unknown }>(
        '/api/ai/roadmap',
        {
          profile: compactProfile,
          careerTitle: params.careerTitle,
          missingSkills: safeMissing,
        },
        signal
      );
      const roadmap = normalizeLearningRoadmap(data.roadmap, params.careerTitle);
      if (!roadmap) {
        throw new Error('Gemini returned an incomplete roadmap. Please retry.');
      }
      return roadmap;
    }
  );
}

export async function generateProjectsApi(
  params: {
    profile: StudentProfile;
    careerTitle: string;
    missingSkills: string[];
  },
  options?: AiRequestOptions
): Promise<CareerProject[]> {
  if (!params?.profile || !params.careerTitle?.trim()) {
    throw new Error('Profile and target career title are required.');
  }

  const compactProfile = toCompactProfile(params.profile);
  const safeMissing = Array.isArray(params.missingSkills)
    ? params.missingSkills
    : [];
  const cacheKey = buildTargetCareerCacheKey(
    'projects',
    params.profile,
    params.careerTitle,
    safeMissing
  );

  return runDeduplicatedRequest<CareerProject[]>(
    cacheKey,
    options,
    async (signal) => {
      const data = await postJson<{ projects?: unknown }>(
        '/api/ai/projects',
        {
          profile: compactProfile,
          careerTitle: params.careerTitle,
          missingSkills: safeMissing,
        },
        signal
      );
      const projects = normalizeCareerProjects(data.projects);
      if (projects.length === 0) {
        throw new Error('Gemini returned no project recommendations. Please retry.');
      }
      return projects;
    }
  );
}

export async function sendAgentChatApi(
  params: {
    profile: StudentProfile;
    activeCareer: CareerPath | null;
    skillGap: SkillGapResult | null;
    messages: ChatMessage[];
    userMessage: string;
  },
  options?: { signal?: AbortSignal }
): Promise<string> {
  if (!params?.userMessage?.trim()) {
    throw new Error('Message cannot be empty.');
  }

  const safeMessages = Array.isArray(params.messages)
    ? params.messages
        .filter(
          (m) =>
            Boolean(m) &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string'
        )
        .slice(-8)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }))
    : [];

  const compactCareer = params.activeCareer
    ? {
        title: params.activeCareer.title,
        requiredSkills: params.activeCareer.requiredSkills,
      }
    : null;

  const compactSkillGap = params.skillGap
    ? {
        completedSkills: params.skillGap.completedSkills,
        missingSkills: params.skillGap.missingSkills,
        readinessPercent: params.skillGap.readinessPercent,
      }
    : null;

  const data = await postJson<{ reply?: string }>(
    '/api/ai/chat',
    {
      profile: params.profile ? toCompactProfile(params.profile) : null,
      activeCareer: compactCareer,
      skillGap: compactSkillGap,
      messages: safeMessages,
      userMessage: params.userMessage,
    },
    options?.signal
  );
  if (typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new Error('AI Career Agent returned an empty reply. Please retry.');
  }
  return data.reply;
}
