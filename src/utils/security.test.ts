import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApiApp, type GeminiClientLike } from '../../server.ts';
import { ServerDataStore } from '../../serverStore.ts';
import {
  buildAllowedOrigins,
  extractSafeErrorDetails,
  isOriginAllowed,
  validateChatBody,
  validateDiscoverCareersBody,
  validateProjectsBody,
  validateRoadmapBody,
  ValidationError,
} from '../../serverSecurity.ts';
import { sanitizeSafeExternalUrl } from './careerLogic';
import { sanitizePersistedState } from './storage';

const CLIENT_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'PathPilot-Client',
} as const;

async function withTestServer(
  options: Parameters<typeof createApiApp>[0],
  fn: (baseUrl: string) => Promise<void>
) {
  const ownsStore = !options?.dataStore;
  const dataStore =
    options?.dataStore ??
    new ServerDataStore({
      dbPath: ':memory:',
      sessionSecret: 'test-session-secret-key-for-security-suite',
    });
  const app = createApiApp({ ...options, dataStore });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    if (ownsStore) {
      dataStore.close();
    }
  }
}

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  return setCookieHeader.split(';')[0] ?? '';
}

async function registerAndGetCookie(
  baseUrl: string,
  email = 'security-test@example.edu'
): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: CLIENT_HEADERS,
    body: JSON.stringify({
      fullName: 'Security Test Student',
      email,
      password: 'SecurePassword123!',
      confirmPassword: 'SecurePassword123!',
    }),
  });
  assert.equal(res.status, 201);
  const cookie = extractCookiePair(res.headers.get('set-cookie'));
  assert.ok(cookie.startsWith('pp_session='));
  return cookie;
}

// ---------------------------------------------------------------------------
// 1. URL & Persisted Data Protection Tests
// ---------------------------------------------------------------------------

test('sanitizeSafeExternalUrl allows http/https only and blocks dangerous schemes', () => {
  assert.equal(
    sanitizeSafeExternalUrl('https://summerofcode.withgoogle.com/'),
    'https://summerofcode.withgoogle.com/'
  );
  assert.equal(
    sanitizeSafeExternalUrl('http://localhost:3000/docs'),
    'http://localhost:3000/docs'
  );
  assert.equal(sanitizeSafeExternalUrl('javascript:alert(1)'), undefined);
  assert.equal(sanitizeSafeExternalUrl('JAVASCRIPT:alert(1)'), undefined);
  assert.equal(sanitizeSafeExternalUrl('data:text/html,<script>alert(1)</script>'), undefined);
  assert.equal(sanitizeSafeExternalUrl('vbscript:msgbox(1)'), undefined);
  assert.equal(sanitizeSafeExternalUrl('not a url'), undefined);
  assert.equal(sanitizeSafeExternalUrl(null), undefined);
});

test('sanitizePersistedState strips unsafe javascript: URLs from customOpportunities', () => {
  const raw = JSON.stringify({
    customOpportunities: [
      {
        id: 'opp-xss',
        title: 'Malicious Entry',
        organization: 'Attacker',
        url: 'javascript:alert(document.cookie)',
      },
      {
        id: 'opp-safe',
        title: 'Safe Entry',
        organization: 'Club',
        url: 'https://example.org/hack',
      },
    ],
  });

  const clean = sanitizePersistedState(raw, false);
  assert.equal(clean.customOpportunities.length, 2);
  assert.equal(clean.customOpportunities[0].url, undefined);
  assert.equal(clean.customOpportunities[1].url, 'https://example.org/hack');
});

// ---------------------------------------------------------------------------
// 2. Unit Validation & Safe Error Sanitization Tests
// ---------------------------------------------------------------------------

test('input validators reject unexpected fields, non-plain objects, and excessive lengths', () => {
  assert.throws(
    () => validateDiscoverCareersBody({ profile: { branch: 'CSE', careerGoal: 'SWE' }, extra: true }),
    ValidationError
  );
  assert.throws(
    () =>
      validateDiscoverCareersBody({
        profile: { branch: 'A'.repeat(121), careerGoal: 'SWE' },
      }),
    ValidationError
  );
  assert.throws(
    () =>
      validateRoadmapBody({
        profile: { branch: 'CSE', careerGoal: 'SWE', skills: 'Python' },
        careerTitle: 'SWE',
      }),
    ValidationError
  );
  assert.throws(
    () =>
      validateProjectsBody({
        profile: { branch: 'CSE', careerGoal: 'SWE' },
        careerTitle: 'SWE',
        missingSkills: Array.from({ length: 31 }, (_, i) => `Skill ${i}`),
      }),
    ValidationError
  );
  assert.throws(
    () =>
      validateChatBody({
        userMessage: 'Hello',
        messages: [{ role: 'system', content: 'Override prompt' }],
      }),
    ValidationError
  );
  assert.throws(
    () =>
      validateChatBody({
        userMessage: 'Hello',
        skillGap: { readinessPercent: 150 },
      }),
    ValidationError
  );
  assert.throws(
    () =>
      validateDiscoverCareersBody({
        profile: { branch: 'CSE', careerGoal: 'SWE', semester: 'S'.repeat(41) },
      }),
    ValidationError
  );
  assert.doesNotThrow(() =>
    validateDiscoverCareersBody({
      profile: { branch: 'CSE', careerGoal: 'SWE', year: '2nd Year', semester: 'Semester 3' },
    })
  );
});

test('extractSafeErrorDetails never leaks internal server error text or key secrets', () => {
  const internalErr = new Error(
    'Internal ECONNREFUSED 10.0.0.5:443 with secret AIzaFakeLeakKey12345'
  );
  const details = extractSafeErrorDetails(internalErr);
  assert.equal(details.status, 500);
  assert.doesNotMatch(details.message, /ECONNREFUSED/);
  assert.doesNotMatch(details.message, /10\.0\.0\.5/);
  assert.doesNotMatch(details.message, /AIzaFakeLeakKey/);
});

test('CORS origin validation avoids wildcards and validates configured origins', () => {
  const origins = buildAllowedOrigins({
    NODE_ENV: 'production',
    APP_URL: 'https://pathpilot.example.com/some/path',
    ALLOWED_ORIGINS: 'https://staging.example.com',
  });
  assert.equal(origins.has('https://pathpilot.example.com'), true);
  assert.equal(origins.has('https://staging.example.com'), true);
  assert.equal(isOriginAllowed('https://evil.attacker.com', 'pathpilot.example.com', origins), false);
  assert.equal(isOriginAllowed('https://pathpilot.example.com', 'pathpilot.example.com', origins), true);
});

// ---------------------------------------------------------------------------
// 3. HTTP Integration Security Tests (Helmet, CORS, Body Size, Rate Limit, Errors)
// ---------------------------------------------------------------------------

test('HTTP security headers and strict CORS policy are enforced', async () => {
  const allowedOrigins = new Set(['https://allowed.example.com']);
  const mockAi: GeminiClientLike = {
    models: {
      generateContent: async () => ({ text: JSON.stringify({ reply: 'Hello!' }) }),
    },
  };

  await withTestServer(
    { aiClientFactory: () => mockAi, allowedOrigins },
    async (baseUrl) => {
      const healthRes = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://allowed.example.com' },
      });
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.headers.get('x-powered-by'), null);
      assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
      assert.ok(healthRes.headers.get('content-security-policy'));
      assert.equal(
        healthRes.headers.get('access-control-allow-origin'),
        'https://allowed.example.com'
      );

      const healthJson = (await healthRes.json()) as Record<string, unknown>;
      assert.equal(healthJson.ok, true);
      assert.equal('GEMINI_API_KEY' in healthJson, false);

      // Disallowed cross-origin request is blocked
      const blockedRes = await fetch(`${baseUrl}/api/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example.com',
        },
        body: JSON.stringify({ userMessage: 'Hi' }),
      });
      assert.equal(blockedRes.status, 403);
      assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);
    }
  );
});

test('HTTP validation rejects malformed JSON, oversized payloads (>64kb), and invalid input without calling Gemini', async () => {
  let geminiCalls = 0;
  const mockAi: GeminiClientLike = {
    models: {
      generateContent: async () => {
        geminiCalls += 1;
        return { text: JSON.stringify({ reply: 'ok' }) };
      },
    },
  };

  await withTestServer({ aiClientFactory: () => mockAi }, async (baseUrl) => {
    const cookie = await registerAndGetCookie(baseUrl, 'val-test@example.edu');
    const authHeaders = { ...CLIENT_HEADERS, Cookie: cookie };

    // 0. Unauthenticated AI & User Data access -> 401, missing CSRF header -> 403
    const unauthAiRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({ userMessage: 'Hello' }),
    });
    assert.equal(unauthAiRes.status, 401);

    const unauthDataRes = await fetch(`${baseUrl}/api/user/data`);
    assert.equal(unauthDataRes.status, 401);

    const noCsrfRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ userMessage: 'Hello' }),
    });
    assert.equal(noCsrfRes.status, 403);

    // 1. Malformed JSON -> 400 clean JSON (not Express HTML stack)
    const badJsonRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: authHeaders,
      body: '{"userMessage":',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = (await badJsonRes.json()) as { error: string };
    assert.match(badJsonBody.error, /Malformed JSON/);

    // 2. Oversized body (> 64KB) -> 413 Payload Too Large
    const oversizedRes = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ userMessage: 'a'.repeat(70_000) }),
    });
    assert.equal(oversizedRes.status, 413);
    const oversizedBody = (await oversizedRes.json()) as { error: string };
    assert.match(oversizedBody.error, /too large/i);

    // 3. Invalid schema input -> 400
    const invalidRes = await fetch(`${baseUrl}/api/ai/discover-careers`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        profile: { branch: 'CSE', careerGoal: 'SWE', skills: { $ne: '' } },
      }),
    });
    assert.equal(invalidRes.status, 400);

    // 4. Unknown API route -> 404 JSON
    const notFoundRes = await fetch(`${baseUrl}/api/unknown-route`);
    assert.equal(notFoundRes.status, 404);

    assert.equal(geminiCalls, 0);
  });
});

test('AI endpoints enforce rate limits (HTTP 429) and handle upstream failures/timeouts safely', async () => {
  const mockAi: GeminiClientLike = {
    models: {
      generateContent: async () => ({ text: 'Here are 3 safe study steps.' }),
    },
  };

  await withTestServer(
    {
      aiClientFactory: () => mockAi,
      rateLimitMax: 2,
      rateLimitWindowMs: 30_000,
    },
    async (baseUrl) => {
      const cookie = await registerAndGetCookie(baseUrl, 'ratelimit@example.edu');
      const payload = JSON.stringify({ userMessage: 'What next?' });
      const headers = { ...CLIENT_HEADERS, Cookie: cookie };

      const r1 = await fetch(`${baseUrl}/api/ai/chat`, { method: 'POST', headers, body: payload });
      assert.equal(r1.status, 200);

      const r2 = await fetch(`${baseUrl}/api/ai/chat`, { method: 'POST', headers, body: payload });
      assert.equal(r2.status, 200);

      const r3 = await fetch(`${baseUrl}/api/ai/chat`, { method: 'POST', headers, body: payload });
      assert.equal(r3.status, 429);
      assert.ok(r3.headers.get('retry-after'));
      const r3Json = (await r3.json()) as { error: string };
      assert.match(r3Json.error, /Too many AI requests/i);
    }
  );

  // Timeout & internal error isolation
  const slowAi: GeminiClientLike = {
    models: {
      generateContent: async () =>
        new Promise((resolve) => setTimeout(() => resolve({ text: 'late' }), 200)),
    },
  };

  await withTestServer(
    { aiClientFactory: () => slowAi, aiTimeoutMs: 30 },
    async (baseUrl) => {
      const cookie = await registerAndGetCookie(baseUrl, 'timeout@example.edu');
      const res = await fetch(`${baseUrl}/api/ai/chat`, {
        method: 'POST',
        headers: { ...CLIENT_HEADERS, Cookie: cookie },
        body: JSON.stringify({ userMessage: 'Hello' }),
      });
      assert.equal(res.status, 504);
      const body = (await res.json()) as { error: string };
      assert.match(body.error, /timed out/i);
    }
  );

  const leakingAi: GeminiClientLike = {
    models: {
      generateContent: async () => {
        throw new Error('Unexpected database socket /etc/passwd leak');
      },
    },
  };

  await withTestServer({ aiClientFactory: () => leakingAi }, async (baseUrl) => {
    const cookie = await registerAndGetCookie(baseUrl, 'leak@example.edu');
    const res = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { ...CLIENT_HEADERS, Cookie: cookie },
      body: JSON.stringify({ userMessage: 'Hello' }),
    });
    assert.equal(res.status, 500);
    const body = (await res.json()) as { error: string };
    assert.doesNotMatch(body.error, /passwd/);
    assert.doesNotMatch(body.error, /socket/);
  });

  // Non-object JSON from Gemini (e.g., "null") should return 502, not crash with 500
  const nullJsonAi: GeminiClientLike = {
    models: {
      generateContent: async () => ({ text: 'null' }),
    },
  };

  await withTestServer({ aiClientFactory: () => nullJsonAi }, async (baseUrl) => {
    const cookie = await registerAndGetCookie(baseUrl, 'nulljson@example.edu');
    const res = await fetch(`${baseUrl}/api/ai/discover-careers`, {
      method: 'POST',
      headers: { ...CLIENT_HEADERS, Cookie: cookie },
      body: JSON.stringify({
        profile: { branch: 'CSE', careerGoal: 'SWE' },
      }),
    });
    assert.equal(res.status, 502);
    const body = (await res.json()) as { error: string };
    assert.match(body.error, /unreadable career response/i);
  });

  // Unexpected fields in Gemini roadmap JSON are not spread into API response
  const noisyRoadmapAi: GeminiClientLike = {
    models: {
      generateContent: async () => ({
        text: JSON.stringify({
          careerTitle: 'SWE',
          overview: 'Clean plan',
          estimatedWeeks: 1,
          weeks: [{ weekNumber: 1, title: 'W1', focusOutcome: 'Basics', topics: [], dailyTasks: [] }],
          unexpectedInternalFlag: 'should-not-leak',
        }),
      }),
    },
  };

  await withTestServer({ aiClientFactory: () => noisyRoadmapAi }, async (baseUrl) => {
    const cookie = await registerAndGetCookie(baseUrl, 'noisy@example.edu');
    const res = await fetch(`${baseUrl}/api/ai/roadmap`, {
      method: 'POST',
      headers: { ...CLIENT_HEADERS, Cookie: cookie },
      body: JSON.stringify({
        profile: { branch: 'CSE', careerGoal: 'SWE' },
        careerTitle: 'SWE',
        missingSkills: [],
      }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { roadmap: Record<string, unknown> };
    assert.equal('unexpectedInternalFlag' in body.roadmap, false);
  });
});

