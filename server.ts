import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  AuthenticationError,
  buildAllowedOrigins,
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createCorsMiddleware,
  createRateLimiter,
  extractSafeErrorDetails,
  isHttpsRequest,
  isPlainObject,
  isQuotaError,
  isTransientError,
  parseCookieHeader,
  UpstreamResponseError,
  validateChatBody,
  validateDiscoverCareersBody,
  validateLoginBody,
  validateProjectsBody,
  validateRegisterBody,
  validateRoadmapBody,
  validateSaveUserDataBody,
  verifyCsrfHeader,
  withTimeout,
} from './serverSecurity.ts';
import {
  DEFAULT_SESSION_TTL_MS,
  SESSION_COOKIE_NAME,
  ServerDataStore,
  StoreConflictError,
  type StoredSessionRecord,
} from './serverStore.ts';
import { mergeLegacyWithUserState, sanitizePersistedState } from './src/utils/storage.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';
const FALLBACK_MODEL_NAME = 'gemini-3.1-flash-lite';
const DEFAULT_AI_TIMEOUT_MS = 28_000;
const STRICT_64KB_LIMIT = 64 * 1024;

interface AuthenticatedRequest extends express.Request {
  authSession?: StoredSessionRecord;
}

export interface GeminiClientLike {
  models: {
    generateContent: (
      params: Parameters<GoogleGenAI['models']['generateContent']>[0]
    ) => Promise<{ text?: string }>;
  };
}

function getGeminiClient(): GeminiClientLike {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to use AI features.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 1
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientError(err) || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function generateContentWithFallback(
  ai: GeminiClientLike,
  request: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  timeoutMs: number
) {
  try {
    return await withTimeout(
      generateWithRetry(() =>
        ai.models.generateContent({
          ...request,
          model: MODEL_NAME,
        })
      ),
      timeoutMs
    );
  } catch (err) {
    if (isQuotaError(err) || isTransientError(err)) {
      return await withTimeout(
        generateWithRetry(() =>
          ai.models.generateContent({
            ...request,
            model: FALLBACK_MODEL_NAME,
          })
        ),
        timeoutMs
      );
    }
    throw err;
  }
}

function parseGeminiJsonObject(
  rawText: string | undefined,
  errorMessage: string
): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse((rawText ?? '{}').trim() || '{}');
    if (!isPlainObject(parsed)) {
      throw new UpstreamResponseError(errorMessage);
    }
    return parsed;
  } catch (err) {
    if (err instanceof UpstreamResponseError) {
      throw err;
    }
    throw new UpstreamResponseError(errorMessage);
  }
}

export interface CreateAppOptions {
  aiClientFactory?: () => GeminiClientLike;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  authRateLimitMax?: number;
  authRateLimitWindowMs?: number;
  aiTimeoutMs?: number;
  allowedOrigins?: ReadonlySet<string>;
  dataStore?: ServerDataStore;
  sessionTtlMs?: number;
}

export function createApiApp(options: CreateAppOptions = {}) {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';
  const sessionTtlMs = options.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;
  const dataStore =
    options.dataStore ??
    new ServerDataStore({
      sessionTtlMs,
    });

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // HTTP security headers via Helmet (compatible with AI Studio preview iframe & Google Fonts)
  app.use(
    helmet({
      frameguard: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: isProd ? ["'self'"] : ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: isProd ? ["'self'"] : ["'self'", 'ws:', 'wss:'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: [
            "'self'",
            'https://aistudio.google.com',
            'https://*.google.com',
            'https://*.googleusercontent.com',
          ],
        },
      },
    })
  );

  const allowedOrigins = options.allowedOrigins ?? buildAllowedOrigins(process.env);
  app.use(createCorsMiddleware(allowedOrigins));

  // Enforce 64KB cap on /api/ai and /api/auth before JSON parsing full user sync payloads
  app.use(['/api/ai', '/api/auth'], (req, res, next) => {
    const contentLengthHeader = req.headers['content-length'];
    if (typeof contentLengthHeader === 'string') {
      const length = Number(contentLengthHeader);
      if (Number.isFinite(length) && length > STRICT_64KB_LIMIT) {
        return res.status(413).json({
          error: 'Request payload is too large. Maximum size is 64KB.',
        });
      }
    }
    return next();
  });

  app.use(express.json({ limit: '512kb' }));

  // Also check parsed object byte size on /api/ai and /api/auth when Transfer-Encoding chunked is used
  app.use(['/api/ai', '/api/auth'], (req, res, next) => {
    if (req.body && Buffer.byteLength(JSON.stringify(req.body), 'utf8') > STRICT_64KB_LIMIT) {
      return res.status(413).json({
        error: 'Request payload is too large. Maximum size is 64KB.',
      });
    }
    return next();
  });

  // Clean JSON parsing and payload-too-large error responses (no Express HTML or stack traces)
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err && typeof err === 'object') {
        const bodyErr = err as { type?: string; status?: number };
        if (bodyErr.type === 'entity.too.large' || bodyErr.status === 413) {
          return res.status(413).json({
            error: 'Request payload is too large.',
          });
        }
        if (bodyErr.type === 'entity.parse.failed' || err instanceof SyntaxError) {
          return res.status(400).json({
            error: 'Malformed JSON request body.',
          });
        }
      }
      return next(err);
    }
  );

  function readSessionFromRequest(req: express.Request): StoredSessionRecord | null {
    const cookies = parseCookieHeader(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    return dataStore.verifySessionToken(token);
  }

  function requireAuth(
    req: AuthenticatedRequest,
    res: express.Response,
    next: express.NextFunction
  ) {
    const session = readSessionFromRequest(req);
    if (!session) {
      return res.status(401).json({
        error: 'Authentication required. Please sign in to continue.',
      });
    }
    req.authSession = session;
    return next();
  }

  function requireCsrfForCookieMutation(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return next();
    }
    if (!verifyCsrfHeader(req)) {
      return res.status(403).json({
        error: 'Missing required security header for state-changing request.',
      });
    }
    return next();
  }

  const aiRateLimiter = createRateLimiter({
    windowMs: options.rateLimitWindowMs ?? 60_000,
    maxRequests: options.rateLimitMax ?? 20,
    keyGenerator: (req) => {
      const authReq = req as AuthenticatedRequest;
      return authReq.authSession?.user.id
        ? `user:${authReq.authSession.user.id}`
        : `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
    },
    errorMessage:
      'Too many AI requests. Please wait a moment before trying again.',
  });

  const authRateLimiter = createRateLimiter({
    windowMs: options.authRateLimitWindowMs ?? 60_000,
    maxRequests: options.authRateLimitMax ?? 40,
    errorMessage:
      'Too many authentication attempts. Please wait a moment and try again.',
  });

  const aiTimeoutMs = options.aiTimeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
  const resolveAiClient = options.aiClientFactory ?? getGeminiClient;

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  // -------------------------------------------------------------------------
  // Authentication Endpoints
  // -------------------------------------------------------------------------

  // Public session status probe for initial page load (avoids noisy 401 console errors on login view)
  app.get('/api/auth/session', (req, res) => {
    const session = readSessionFromRequest(req);
    if (!session) {
      return res.json({
        authenticated: false,
        user: null,
      });
    }
    const userData = dataStore.getUserData(session.user.id);
    return res.json({
      authenticated: true,
      user: session.user,
      themePreference: userData?.themePreference ?? 'dark',
    });
  });

  // Strict authenticated identity route (returns 401 when unauthenticated/revoked/expired)
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const session = req.authSession!;
    const userData = dataStore.getUserData(session.user.id);
    return res.json({
      authenticated: true,
      user: session.user,
      themePreference: userData?.themePreference ?? 'dark',
    });
  });

  app.post(
    '/api/auth/register',
    authRateLimiter,
    requireCsrfForCookieMutation,
    async (req, res) => {
      try {
        const input = validateRegisterBody(req.body);
        const user = await dataStore.createUser({
          fullName: input.fullName,
          email: input.email,
          password: input.password,
          themePreference: input.themePreference,
        });
        const session = dataStore.createSession(user.id, sessionTtlMs);
        const isHttps = isHttpsRequest(req);
        res.setHeader(
          'Set-Cookie',
          buildSessionCookieHeader(SESSION_COOKIE_NAME, session.token, sessionTtlMs, isHttps)
        );
        const userData = dataStore.getUserData(user.id);
        return res.status(201).json({
          user,
          themePreference: userData?.themePreference ?? 'dark',
          state: null,
        });
      } catch (err) {
        if (err instanceof StoreConflictError) {
          return res.status(409).json({ error: err.message });
        }
        const { status, message } = extractSafeErrorDetails(err);
        return res.status(status).json({ error: message });
      }
    }
  );

  app.post(
    '/api/auth/login',
    authRateLimiter,
    requireCsrfForCookieMutation,
    async (req, res) => {
      try {
        const input = validateLoginBody(req.body);
        const user = await dataStore.verifyCredentials(input.email, input.password);
        if (!user) {
          throw new AuthenticationError('Invalid email or password.');
        }

        const session = dataStore.createSession(user.id, sessionTtlMs);
        const isHttps = isHttpsRequest(req);
        res.setHeader(
          'Set-Cookie',
          buildSessionCookieHeader(SESSION_COOKIE_NAME, session.token, sessionTtlMs, isHttps)
        );

        const userData = dataStore.getUserData(user.id);
        const safeState =
          userData?.state && isPlainObject(userData.state)
            ? sanitizePersistedState(JSON.stringify(userData.state), false)
            : null;

        return res.json({
          user,
          themePreference: userData?.themePreference ?? 'dark',
          state: safeState,
        });
      } catch (err) {
        const { status, message } = extractSafeErrorDetails(err);
        return res.status(status).json({ error: message });
      }
    }
  );

  app.post('/api/auth/logout', requireCsrfForCookieMutation, (req, res) => {
    const session = readSessionFromRequest(req);
    if (session) {
      dataStore.revokeSession(session.sessionId);
    }
    const isHttps = isHttpsRequest(req);
    res.setHeader(
      'Set-Cookie',
      buildClearSessionCookieHeader(SESSION_COOKIE_NAME, isHttps)
    );
    return res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Isolated Per-User Data Endpoints (Strict Session Ownership)
  // -------------------------------------------------------------------------

  app.get('/api/user/data', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authSession!.user.id;
    const record = dataStore.getUserData(userId);
    if (!record) {
      return res.status(404).json({ error: 'User data record not found.' });
    }
    const safeState =
      record.state && isPlainObject(record.state)
        ? sanitizePersistedState(JSON.stringify(record.state), false)
        : null;

    return res.json({
      state: safeState,
      themePreference: record.themePreference,
      updatedAt: record.updatedAt,
    });
  });

  app.put(
    '/api/user/data',
    requireAuth,
    requireCsrfForCookieMutation,
    (req: AuthenticatedRequest, res) => {
      try {
        const userId = req.authSession!.user.id;
        const payload = validateSaveUserDataBody(req.body);
        let sanitizedState: unknown | null | undefined = undefined;
        if (Object.prototype.hasOwnProperty.call(payload, 'state')) {
          sanitizedState =
            payload.state === null
              ? null
              : sanitizePersistedState(JSON.stringify(payload.state), false);
        }

        const saved = dataStore.saveUserData(userId, {
          ...(sanitizedState !== undefined ? { state: sanitizedState } : {}),
          ...(payload.themePreference !== undefined
            ? { themePreference: payload.themePreference }
            : {}),
        });

        return res.json({
          state: saved.state,
          themePreference: saved.themePreference,
          updatedAt: saved.updatedAt,
        });
      } catch (err) {
        const { status, message } = extractSafeErrorDetails(err);
        return res.status(status).json({ error: message });
      }
    }
  );

  app.post(
    '/api/user/migrate-legacy',
    requireAuth,
    requireCsrfForCookieMutation,
    (req: AuthenticatedRequest, res) => {
      try {
        if (!isPlainObject(req.body) || !isPlainObject(req.body.legacyState)) {
          return res
            .status(400)
            .json({ error: 'legacyState object is required for migration.' });
        }
        const userId = req.authSession!.user.id;
        const currentRecord = dataStore.getUserData(userId);
        const currentState =
          currentRecord?.state && isPlainObject(currentRecord.state)
            ? sanitizePersistedState(JSON.stringify(currentRecord.state), false)
            : null;
        const legacySanitized = sanitizePersistedState(
          JSON.stringify(req.body.legacyState),
          false
        );

        const merged = mergeLegacyWithUserState(currentState, legacySanitized);
        const saved = dataStore.saveUserData(userId, { state: merged });
        return res.json({
          state: saved.state,
          themePreference: saved.themePreference,
          updatedAt: saved.updatedAt,
        });
      } catch (err) {
        const { status, message } = extractSafeErrorDetails(err);
        return res.status(status).json({ error: message });
      }
    }
  );

  // Protect all AI routes with authenticated session + user-scoped rate limiter
  app.use('/api/ai', requireAuth, requireCsrfForCookieMutation, aiRateLimiter);

  // 1. Career Discovery
  app.post('/api/ai/discover-careers', async (req, res) => {
    try {
      const { profile } = validateDiscoverCareersBody(req.body);
      const ai = resolveAiClient();

      const academicStage = profile.semester
        ? `${profile.year}, ${profile.semester}`
        : profile.year;
      const prompt = `Analyze this student profile and recommend exactly 3 distinct, realistic career paths tailored for them:
- Student Name: ${profile.name}
- Education: ${profile.educationLevel} — ${profile.degree} in ${profile.branch} (${academicStage})
- Interests: ${profile.interests.join(', ') || 'General engineering'}
- Current Skills: ${profile.skills.join(', ') || 'Beginner fundamentals'}
- Career Goal: ${profile.careerGoal}

Tailor timelines and expectations to their current semester (${academicStage}). Keep explanations encouraging, concrete, and realistic for a college student. Include 8-10 specific requiredSkills per career so a skill-gap analyzer can compare them cleanly against the student's current skills.`;

      const response = await generateContentWithFallback(
        ai,
        {
          contents: prompt,
          config: {
            systemInstruction:
              'You are PathPilot AI, an expert university career advisor for engineering and technology students. Return strictly valid JSON matching the schema.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                careers: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING, description: 'Short URL-friendly slug id' },
                      title: { type: Type.STRING },
                      tagline: { type: Type.STRING },
                      matchReason: {
                        type: Type.STRING,
                        description: 'Why this career fits the student interests, branch, and skills',
                      },
                      dayInTheLife: { type: Type.STRING },
                      entryRoles: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      requiredSkills: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      growthOutlook: { type: Type.STRING },
                      typicalTimeline: { type: Type.STRING },
                    },
                    required: [
                      'id',
                      'title',
                      'tagline',
                      'matchReason',
                      'dayInTheLife',
                      'entryRoles',
                      'requiredSkills',
                      'growthOutlook',
                      'typicalTimeline',
                    ],
                  },
                },
              },
              required: ['careers'],
            },
          },
        },
        aiTimeoutMs
      );

      const parsed = parseGeminiJsonObject(
        response.text,
        'Gemini returned an unreadable career response. Please retry.'
      );

      if (!Array.isArray(parsed.careers) || parsed.careers.length === 0) {
        return res.status(502).json({
          error: 'Gemini returned an empty career recommendation list. Please retry.',
        });
      }

      return res.json({ careers: parsed.careers.slice(0, 3) });
    } catch (err) {
      const { status, message } = extractSafeErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 2. Personalized Roadmap
  app.post('/api/ai/roadmap', async (req, res) => {
    try {
      const { profile, careerTitle, missingSkills } = validateRoadmapBody(req.body);
      const ai = resolveAiClient();

      const academicStage = profile.semester
        ? `${profile.year}, ${profile.semester}`
        : profile.year;
      const prompt = `Build a practical 12-week learning roadmap for this student:
- Degree / Stage: ${profile.degree} ${profile.branch} (${academicStage})
- Target Career: ${careerTitle}
- Current Skills: ${profile.skills.join(', ')}
- Missing Skills to Acquire: ${missingSkills.join(', ') || 'Core career foundations'}
- Student Goal: ${profile.careerGoal}

For each of the 12 weeks (weekNumber 1 through 12), provide:
- weekNumber (1 to 12)
- title (short, specific week title)
- focusOutcome (concise weekly goal in 1 sentence)
- topics (3 short study topics connected with ${academicStage} coursework)
- dailyTasks (3 achievable daily tasks taking 30-90 minutes each, realistic alongside ${academicStage} college classes).`;

      const response = await generateContentWithFallback(
        ai,
        {
          contents: prompt,
          config: {
            systemInstruction:
              'You are PathPilot AI, an academic and career mentor. Generate all 12 weeks with concise strings (under 14 words each) and return strictly valid JSON.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                careerTitle: { type: Type.STRING },
                overview: { type: Type.STRING },
                estimatedWeeks: { type: Type.INTEGER },
                weeks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      weekNumber: { type: Type.INTEGER },
                      title: { type: Type.STRING },
                      focusOutcome: { type: Type.STRING },
                      topics: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      dailyTasks: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            id: { type: Type.STRING },
                            dayLabel: { type: Type.STRING },
                            task: { type: Type.STRING },
                            durationMinutes: { type: Type.INTEGER },
                          },
                          required: ['id', 'dayLabel', 'task', 'durationMinutes'],
                        },
                      },
                    },
                    required: [
                      'weekNumber',
                      'title',
                      'focusOutcome',
                      'topics',
                      'dailyTasks',
                    ],
                  },
                },
              },
              required: ['careerTitle', 'overview', 'estimatedWeeks', 'weeks'],
            },
          },
        },
        aiTimeoutMs
      );

      const parsed = parseGeminiJsonObject(
        response.text,
        'Gemini returned an unreadable roadmap response. Please retry.'
      );

      if (!Array.isArray(parsed.weeks) || parsed.weeks.length === 0) {
        return res
          .status(502)
          .json({ error: 'Gemini returned an empty roadmap. Please try again.' });
      }

      return res.json({
        roadmap: {
          careerTitle:
            typeof parsed.careerTitle === 'string'
              ? parsed.careerTitle
              : careerTitle,
          overview: typeof parsed.overview === 'string' ? parsed.overview : '',
          estimatedWeeks: parsed.weeks.length,
          generatedAt: new Date().toISOString(),
          weeks: parsed.weeks,
        },
      });
    } catch (err) {
      const { status, message } = extractSafeErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 3. Project Builder
  app.post('/api/ai/projects', async (req, res) => {
    try {
      const { profile, careerTitle, missingSkills } = validateProjectsBody(req.body);
      const ai = resolveAiClient();

      const academicStage = profile.semester
        ? `${profile.year}, ${profile.semester}`
        : profile.year;
      const prompt = `Suggest exactly 5 practical portfolio projects (2 Beginner, 2 Intermediate, 1 Advanced) for this student:
- Student: ${profile.branch || 'Engineering'} (${academicStage})
- Target Career: ${careerTitle}
- Current Skills: ${profile.skills.join(', ')}
- Skills to Practice: ${missingSkills.join(', ')}
- Career Goal: ${profile.careerGoal}

Each project must be concrete, buildable alongside ${academicStage} classes, and list specific deliverables and skills applied.`;

      const response = await generateContentWithFallback(
        ai,
        {
          contents: prompt,
          config: {
            systemInstruction:
              'You are PathPilot AI, helping college students build high-signal portfolio projects for internships. Return strictly valid JSON with exactly 5 projects: 2 Beginner, 2 Intermediate, and 1 Advanced.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                projects: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      title: { type: Type.STRING },
                      level: {
                        type: Type.STRING,
                        description: 'Must be Beginner, Intermediate, or Advanced',
                      },
                      summary: { type: Type.STRING },
                      skillsApplied: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      deliverables: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      estimatedHours: { type: Type.INTEGER },
                      whyItMatters: { type: Type.STRING },
                    },
                    required: [
                      'id',
                      'title',
                      'level',
                      'summary',
                      'skillsApplied',
                      'deliverables',
                      'estimatedHours',
                      'whyItMatters',
                    ],
                  },
                },
              },
              required: ['projects'],
            },
          },
        },
        aiTimeoutMs
      );

      const parsed = parseGeminiJsonObject(
        response.text,
        'Gemini returned an unreadable projects response. Please retry.'
      );

      if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
        return res
          .status(502)
          .json({ error: 'Gemini returned no projects. Please retry.' });
      }

      return res.json({ projects: parsed.projects.slice(0, 5) });
    } catch (err) {
      const { status, message } = extractSafeErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 4. AI Career Agent Chat
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { profile, activeCareer, skillGap, messages, userMessage } =
        validateChatBody(req.body);
      const ai = resolveAiClient();

      const academicStage = profile?.semester
        ? `${profile.year}, ${profile.semester}`
        : profile?.year || '';
      const systemInstruction = `You are PathPilot AI Career Agent, a warm, practical, honest career mentor for college students.
You know this student's saved profile:
- Name: ${profile?.name || 'Student'}
- Education: ${profile?.educationLevel || ''} ${profile?.degree || ''} in ${profile?.branch || ''} (${academicStage})
- Interests: ${(profile?.interests || []).join(', ') || 'Not specified'}
- Current Skills: ${(profile?.skills || []).join(', ') || 'None listed yet'}
- Career Goal: ${profile?.careerGoal || 'Exploring options'}
- Selected Target Career: ${activeCareer?.title || 'Not selected yet'}
- Skill Readiness: ${skillGap ? `${skillGap.readinessPercent}% (Completed: ${skillGap.completedSkills.join(', ') || 'None'}; Missing: ${skillGap.missingSkills.join(', ') || 'None'})` : 'Not calculated yet'}

Guidelines:
1. Reference the student's actual academic year, semester, branch, skills, and target career directly.
2. Give concrete, bite-sized next steps a busy college student can execute this week.
3. Distinguish between studying a skill and proving it with completed project deliverables.
4. Be encouraging without empty hype. Use short paragraphs and crisp bullet points.`;

      const historyText = messages
        .map((m) => `${m.role === 'user' ? 'Student' : 'PathPilot AI'}: ${m.content}`)
        .join('\n\n');

      const fullPrompt = historyText
        ? `Previous conversation:\n${historyText}\n\nStudent's new question: ${userMessage}`
        : userMessage;

      const response = await generateContentWithFallback(
        ai,
        {
          contents: fullPrompt,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        },
        aiTimeoutMs
      );

      const reply = (response.text ?? '').trim();
      if (!reply) {
        return res
          .status(502)
          .json({ error: 'Gemini returned an empty response. Please try again.' });
      }

      return res.json({ reply });
    } catch (err) {
      const { status, message } = extractSafeErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // Catch unknown API endpoints cleanly with JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}

async function startServer() {
  const app = createApiApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PathPilot AI server running on http://localhost:${PORT}`);
  });
}

function isDirectExecution(): boolean {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  startServer().catch(() => {
    console.error('Failed to start PathPilot AI server.');
    process.exit(1);
  });
}
