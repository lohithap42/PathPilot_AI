import type { NextFunction, Request, Response } from 'express';

export class ValidationError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class AuthenticationError extends Error {
  readonly status = 401;
  constructor(message = 'Authentication required. Please sign in.') {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = 'Access denied.') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class GatewayTimeoutError extends Error {
  readonly status = 504;
  constructor(message = 'AI service request timed out. Please retry.') {
    super(message);
    this.name = 'GatewayTimeoutError';
  }
}

export class UpstreamResponseError extends Error {
  readonly status = 502;
  constructor(message = 'Gemini returned an unreadable response. Please retry.') {
    super(message);
    this.name = 'UpstreamResponseError';
  }
}

export interface ValidatedProfile {
  name: string;
  educationLevel: string;
  degree: string;
  branch: string;
  year: string;
  semester: string;
  interests: string[];
  skills: string[];
  careerGoal: string;
}

export interface ValidatedDiscoverCareersInput {
  profile: ValidatedProfile;
}

export interface ValidatedRoadmapInput {
  profile: ValidatedProfile;
  careerTitle: string;
  missingSkills: string[];
}

export interface ValidatedProjectsInput {
  profile: ValidatedProfile;
  careerTitle: string;
  missingSkills: string[];
}

export interface ValidatedChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ValidatedChatInput {
  profile: ValidatedProfile | null;
  activeCareer: { title: string; requiredSkills: string[] } | null;
  skillGap: {
    completedSkills: string[];
    missingSkills: string[];
    readinessPercent: number;
  } | null;
  messages: ValidatedChatMessage[];
  userMessage: string;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function assertAllowedKeys(
  obj: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  label: string
): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.has(key)) {
      throw new ValidationError(`Unexpected field in ${label}: ${key}`);
    }
  }
}

function stripControlChars(input: string, preserveNewlines = false): string {
  // Remove ASCII control characters (and DEL) except optional \n and \t
  if (preserveNewlines) {
    return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  }
  return input.replace(/[\u0000-\u001F\u007F]/g, ' ');
}

function validateRequiredString(
  value: unknown,
  fieldLabel: string,
  maxLength: number,
  preserveNewlines = false
): string {
  if (typeof value !== 'string') {
    throw new ValidationError(`${fieldLabel} must be a text string.`);
  }
  if (value.length > maxLength * 2) {
    throw new ValidationError(
      `${fieldLabel} exceeds the maximum length of ${maxLength} characters.`
    );
  }
  const cleaned = stripControlChars(value, preserveNewlines).trim();
  if (!cleaned) {
    throw new ValidationError(`${fieldLabel} is required.`);
  }
  if (cleaned.length > maxLength) {
    throw new ValidationError(
      `${fieldLabel} must be at most ${maxLength} characters.`
    );
  }
  return cleaned;
}

function validateOptionalString(
  value: unknown,
  fieldLabel: string,
  maxLength: number,
  defaultValue = ''
): string {
  if (value === undefined || value === null) return defaultValue;
  if (typeof value !== 'string') {
    throw new ValidationError(`${fieldLabel} must be a text string.`);
  }
  if (value.length > maxLength * 2) {
    throw new ValidationError(
      `${fieldLabel} exceeds the maximum length of ${maxLength} characters.`
    );
  }
  const cleaned = stripControlChars(value, false).trim();
  if (cleaned.length > maxLength) {
    throw new ValidationError(
      `${fieldLabel} must be at most ${maxLength} characters.`
    );
  }
  return cleaned;
}

function validateStringArray(
  value: unknown,
  fieldLabel: string,
  options: { maxItems: number; maxItemLength: number }
): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new ValidationError(`${fieldLabel} must be an array of strings.`);
  }
  if (value.length > options.maxItems) {
    throw new ValidationError(
      `${fieldLabel} cannot exceed ${options.maxItems} items.`
    );
  }

  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      throw new ValidationError(`${fieldLabel} items must be text strings.`);
    }
    const cleaned = stripControlChars(item, false).trim();
    if (!cleaned) continue;
    if (cleaned.length > options.maxItemLength) {
      throw new ValidationError(
        `Each entry in ${fieldLabel} must be at most ${options.maxItemLength} characters.`
      );
    }
    out.push(cleaned);
  }
  return out;
}

const ALLOWED_PROFILE_KEYS = new Set([
  'name',
  'educationLevel',
  'degree',
  'branch',
  'year',
  'semester',
  'interests',
  'skills',
  'careerGoal',
  'updatedAt',
]);

function validateProfileObject(
  rawProfile: unknown,
  requireDiscoverFields: boolean
): ValidatedProfile {
  if (!isPlainObject(rawProfile)) {
    throw new ValidationError('Student profile must be an object.');
  }
  assertAllowedKeys(rawProfile, ALLOWED_PROFILE_KEYS, 'profile');

  if (rawProfile.updatedAt !== undefined && typeof rawProfile.updatedAt !== 'string') {
    throw new ValidationError('profile.updatedAt must be a string.');
  }

  const branch = requireDiscoverFields
    ? validateRequiredString(rawProfile.branch, 'Branch / Major', 120)
    : validateOptionalString(rawProfile.branch, 'Branch / Major', 120);

  const careerGoal = requireDiscoverFields
    ? validateRequiredString(rawProfile.careerGoal, 'Career Goal', 400)
    : validateOptionalString(rawProfile.careerGoal, 'Career Goal', 400);

  return {
    name: validateOptionalString(rawProfile.name, 'Name', 100, 'Student') || 'Student',
    educationLevel:
      validateOptionalString(
        rawProfile.educationLevel,
        'Education Level',
        80,
        'Undergraduate'
      ) || 'Undergraduate',
    degree: validateOptionalString(rawProfile.degree, 'Degree', 80),
    branch,
    year: validateOptionalString(rawProfile.year, 'Year', 60, 'Undergraduate') || 'Undergraduate',
    semester: validateOptionalString(rawProfile.semester, 'Semester', 40),
    interests: validateStringArray(rawProfile.interests, 'Interests', {
      maxItems: 25,
      maxItemLength: 80,
    }),
    skills: validateStringArray(rawProfile.skills, 'Skills', {
      maxItems: 40,
      maxItemLength: 80,
    }),
    careerGoal,
  };
}

export function validateDiscoverCareersBody(
  body: unknown
): ValidatedDiscoverCareersInput {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object.');
  }
  assertAllowedKeys(body, new Set(['profile']), 'request');
  return {
    profile: validateProfileObject(body.profile, true),
  };
}

function validateCareerTargetBody(
  body: unknown
): ValidatedRoadmapInput {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object.');
  }
  assertAllowedKeys(
    body,
    new Set(['profile', 'careerTitle', 'missingSkills']),
    'request'
  );
  return {
    profile: validateProfileObject(body.profile, false),
    careerTitle: validateRequiredString(body.careerTitle, 'Target career title', 140),
    missingSkills: validateStringArray(body.missingSkills, 'Missing skills', {
      maxItems: 30,
      maxItemLength: 80,
    }),
  };
}

export function validateRoadmapBody(body: unknown): ValidatedRoadmapInput {
  return validateCareerTargetBody(body);
}

export function validateProjectsBody(body: unknown): ValidatedProjectsInput {
  return validateCareerTargetBody(body);
}

export function validateChatBody(body: unknown): ValidatedChatInput {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object.');
  }
  assertAllowedKeys(
    body,
    new Set(['profile', 'activeCareer', 'skillGap', 'messages', 'userMessage']),
    'request'
  );

  const userMessage = validateRequiredString(
    body.userMessage,
    'Message',
    1500,
    true
  );

  const profile =
    body.profile === undefined || body.profile === null
      ? null
      : validateProfileObject(body.profile, false);

  let activeCareer: ValidatedChatInput['activeCareer'] = null;
  if (body.activeCareer !== undefined && body.activeCareer !== null) {
    if (!isPlainObject(body.activeCareer)) {
      throw new ValidationError('activeCareer must be an object or null.');
    }
    const title = validateOptionalString(
      body.activeCareer.title,
      'Active career title',
      140
    );
    const requiredSkills = validateStringArray(
      body.activeCareer.requiredSkills,
      'Active career skills',
      { maxItems: 30, maxItemLength: 80 }
    );
    if (title) {
      activeCareer = { title, requiredSkills };
    }
  }

  let skillGap: ValidatedChatInput['skillGap'] = null;
  if (body.skillGap !== undefined && body.skillGap !== null) {
    if (!isPlainObject(body.skillGap)) {
      throw new ValidationError('skillGap must be an object or null.');
    }
    const completedSkills = validateStringArray(
      body.skillGap.completedSkills,
      'Completed skills',
      { maxItems: 30, maxItemLength: 80 }
    );
    const missingSkills = validateStringArray(
      body.skillGap.missingSkills,
      'Missing skills',
      { maxItems: 30, maxItemLength: 80 }
    );
    let readinessPercent = 0;
    if (
      body.skillGap.readinessPercent !== undefined &&
      body.skillGap.readinessPercent !== null
    ) {
      if (
        typeof body.skillGap.readinessPercent !== 'number' ||
        !Number.isFinite(body.skillGap.readinessPercent) ||
        body.skillGap.readinessPercent < 0 ||
        body.skillGap.readinessPercent > 100
      ) {
        throw new ValidationError(
          'skillGap.readinessPercent must be a number between 0 and 100.'
        );
      }
      readinessPercent = Math.round(body.skillGap.readinessPercent);
    }
    skillGap = { completedSkills, missingSkills, readinessPercent };
  }

  const messages: ValidatedChatMessage[] = [];
  if (body.messages !== undefined && body.messages !== null) {
    if (!Array.isArray(body.messages)) {
      throw new ValidationError('messages must be an array.');
    }
    if (body.messages.length > 50) {
      throw new ValidationError('Conversation history cannot exceed 50 messages.');
    }
    for (const msg of body.messages) {
      if (!isPlainObject(msg)) {
        throw new ValidationError('Each chat message must be an object.');
      }
      if (msg.role !== 'user' && msg.role !== 'assistant') {
        throw new ValidationError('Chat message role must be user or assistant.');
      }
      const content = validateRequiredString(msg.content, 'Chat message content', 2500, true);
      messages.push({ role: msg.role, content });
    }
  }

  return {
    profile,
    activeCareer,
    skillGap,
    messages: messages.slice(-8),
    userMessage,
  };
}

// ---------------------------------------------------------------------------
// Authentication, Cookie & User Data Validation
// ---------------------------------------------------------------------------

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface ValidatedRegisterInput {
  fullName: string;
  email: string;
  password: string;
  themePreference?: 'light' | 'dark';
}

export interface ValidatedLoginInput {
  email: string;
  password: string;
}

export function validateThemePreference(value: unknown): 'light' | 'dark' | undefined {
  if (value === undefined || value === null) return undefined;
  if (value !== 'light' && value !== 'dark') {
    throw new ValidationError('Theme preference must be "light" or "dark".');
  }
  return value;
}

export function validateRegisterBody(body: unknown): ValidatedRegisterInput {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object.');
  }
  assertAllowedKeys(
    body,
    new Set(['fullName', 'email', 'password', 'confirmPassword', 'themePreference']),
    'registration'
  );

  const fullName = validateRequiredString(body.fullName, 'Full name', 100);
  if (fullName.length < 2) {
    throw new ValidationError('Full name must be at least 2 characters.');
  }

  const email = validateRequiredString(body.email, 'Email address', 160).toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw new ValidationError('Please enter a valid email address.');
  }

  if (typeof body.password !== 'string') {
    throw new ValidationError('Password is required.');
  }
  if (body.password.length < 8) {
    throw new ValidationError('Password must be at least 8 characters long.');
  }
  if (body.password.length > 128) {
    throw new ValidationError('Password cannot exceed 128 characters.');
  }

  if (typeof body.confirmPassword !== 'string' || body.confirmPassword !== body.password) {
    throw new ValidationError('Passwords do not match.');
  }

  const themePreference = validateThemePreference(body.themePreference);

  return {
    fullName,
    email,
    password: body.password,
    ...(themePreference ? { themePreference } : {}),
  };
}

export function validateLoginBody(body: unknown): ValidatedLoginInput {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object.');
  }
  assertAllowedKeys(body, new Set(['email', 'password']), 'login');

  const email = validateRequiredString(body.email, 'Email address', 160).toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    throw new ValidationError('Please enter a valid email address.');
  }

  if (typeof body.password !== 'string' || body.password.length === 0) {
    throw new ValidationError('Password is required.');
  }
  if (body.password.length > 128) {
    throw new ValidationError('Invalid email or password.');
  }

  return { email, password: body.password };
}

export function validateSaveUserDataBody(body: unknown): {
  state?: unknown | null;
  themePreference?: 'light' | 'dark';
} {
  if (!isPlainObject(body)) {
    throw new ValidationError('Request body must be a JSON object.');
  }
  assertAllowedKeys(body, new Set(['state', 'themePreference']), 'user data');

  const themePreference = validateThemePreference(body.themePreference);
  const hasState = Object.prototype.hasOwnProperty.call(body, 'state');

  if (hasState && body.state !== null && !isPlainObject(body.state)) {
    throw new ValidationError('state must be a JSON object or null.');
  }
  if (!hasState && themePreference === undefined) {
    throw new ValidationError('Provide state or themePreference to update.');
  }

  return {
    ...(hasState ? { state: body.state } : {}),
    ...(themePreference !== undefined ? { themePreference } : {}),
  };
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = pair.slice(0, eqIndex).trim();
    const rawValue = pair.slice(eqIndex + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch {
      cookies[name] = rawValue;
    }
  }
  return cookies;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export function buildSessionCookieHeader(
  cookieName: string,
  token: string,
  maxAgeMs: number,
  isHttps: boolean
): string {
  const maxAgeSeconds = Math.max(0, Math.floor(maxAgeMs / 1000));
  const parts = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(
  cookieName: string,
  isHttps: boolean
): string {
  const parts = [
    `${cookieName}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function verifyCsrfHeader(req: Request): boolean {
  // For cookie-authenticated state-changing requests, require custom header
  // (browsers block cross-origin simple requests from setting X-Requested-With unless CORS-allowed)
  const requestedWith = req.headers['x-requested-with'];
  return typeof requestedWith === 'string' && requestedWith === 'PathPilot-Client';
}

// ---------------------------------------------------------------------------
// Rate Limiting (In-memory fixed-window per authenticated user or client IP)
// ---------------------------------------------------------------------------

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  now?: () => number;
  keyGenerator?: (req: Request) => string;
  errorMessage?: string;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const windowMs = Math.max(100, options.windowMs);
  const maxRequests = Math.max(1, options.maxRequests);
  const nowFn = options.now ?? (() => Date.now());
  const keyGen =
    options.keyGenerator ??
    ((req: Request) => req.ip || req.socket?.remoteAddress || 'unknown-client');
  const errorMessage =
    options.errorMessage ??
    'Too many AI requests. Please wait a moment before trying again.';
  const buckets = new Map<string, RateBucket>();

  return function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    const now = nowFn();
    const clientKey = keyGen(req);

    if (buckets.size > 500) {
      for (const [key, bucket] of buckets.entries()) {
        if (bucket.resetAt <= now) {
          buckets.delete(key);
        }
      }
    }

    let bucket = buckets.get(clientKey);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(clientKey, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, maxRequests - bucket.count);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(maxRequests));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (bucket.count > maxRequests) {
      res.setHeader('Retry-After', String(resetSeconds));
      return res.status(429).json({
        error: errorMessage,
      });
    }

    return next();
  };
}

// ---------------------------------------------------------------------------
// CORS Configuration (Strict Origin Check, No Wildcard)
// ---------------------------------------------------------------------------

export function buildAllowedOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const allowed = new Set<string>();

  if (env.APP_URL && env.APP_URL !== 'MY_APP_URL') {
    try {
      const parsed = new URL(env.APP_URL);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        allowed.add(parsed.origin);
      }
    } catch {
      // Ignore invalid APP_URL placeholder
    }
  }

  if (env.ALLOWED_ORIGINS) {
    for (const raw of env.ALLOWED_ORIGINS.split(',')) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          allowed.add(parsed.origin);
        }
      } catch {
        // Ignore invalid origin entries
      }
    }
  }

  if (env.NODE_ENV !== 'production') {
    const port = env.PORT || '3000';
    allowed.add(`http://localhost:${port}`);
    allowed.add(`http://127.0.0.1:${port}`);
    allowed.add(`http://0.0.0.0:${port}`);
  }

  return allowed;
}

export function isOriginAllowed(
  origin: string | undefined,
  reqHostHeader: string | undefined,
  allowedOrigins: ReadonlySet<string>
): boolean {
  if (!origin) return true; // Same-origin or non-browser request without Origin
  if (allowedOrigins.has(origin)) return true;

  if (reqHostHeader) {
    try {
      const parsedOrigin = new URL(origin);
      const normalizedHost = reqHostHeader.split(',')[0].trim().toLowerCase();
      if (parsedOrigin.host.toLowerCase() === normalizedHost) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

export function createCorsMiddleware(allowedOrigins: ReadonlySet<string>) {
  return function corsMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    const origin =
      typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const forwardedHost =
      typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host']
        : typeof req.headers.host === 'string'
          ? req.headers.host
          : undefined;

    if (origin) {
      if (!isOriginAllowed(origin, forwardedHost, allowedOrigins)) {
        if (req.path.startsWith('/api')) {
          return res.status(403).json({ error: 'Cross-origin request blocked.' });
        }
        return next();
      }

      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With');
    }

    if (req.method === 'OPTIONS' && req.path.startsWith('/api')) {
      return res.status(204).end();
    }

    return next();
  };
}

// ---------------------------------------------------------------------------
// Timeouts & Safe Error Responses
// ---------------------------------------------------------------------------

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new GatewayTimeoutError());
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export function isQuotaMessage(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate-limit')
  );
}

export function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : '';
  return isQuotaMessage(msg);
}

export function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : '';
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand')
  );
}

export function extractSafeErrorDetails(err: unknown): {
  status: number;
  message: string;
} {
  if (err instanceof ValidationError) {
    return { status: 400, message: err.message };
  }
  if (err instanceof AuthenticationError) {
    return { status: 401, message: err.message };
  }
  if (err instanceof ForbiddenError) {
    return { status: 403, message: err.message };
  }
  if (err instanceof UpstreamResponseError) {
    return { status: 502, message: err.message };
  }
  if (err instanceof GatewayTimeoutError) {
    return {
      status: 504,
      message: 'AI service timed out. Please click Retry in a moment.',
    };
  }

  if (err instanceof Error) {
    let msg = err.message || '';
    if (msg.startsWith('{')) {
      try {
        const parsed: unknown = JSON.parse(msg);
        if (
          isPlainObject(parsed) &&
          isPlainObject(parsed.error) &&
          typeof parsed.error.message === 'string'
        ) {
          msg = parsed.error.message;
        }
      } catch {
        // Ignore invalid JSON
      }
    }

    if (msg.includes('GEMINI_API_KEY')) {
      return {
        status: 503,
        message:
          'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to use AI features.',
      };
    }
    if (isQuotaMessage(msg)) {
      return {
        status: 429,
        message:
          'Daily free-tier Gemini AI quota limit reached. Please wait a moment and try again, or verify your key in Settings > Secrets.',
      };
    }
    if (
      msg.includes('high demand') ||
      msg.includes('UNAVAILABLE') ||
      msg.includes('503')
    ) {
      return {
        status: 503,
        message:
          'Gemini AI is temporarily experiencing high demand. Please click Retry in a moment.',
      };
    }
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      return {
        status: 401,
        message:
          'Gemini API key was rejected. Please verify your API key in Settings > Secrets.',
      };
    }
  }

  return {
    status: 500,
    message: 'An error occurred while communicating with Gemini AI. Please retry.',
  };
}
