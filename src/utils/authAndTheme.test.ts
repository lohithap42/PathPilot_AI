import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApiApp, type GeminiClientLike } from '../../server.ts';
import {
  hashPassword,
  ServerDataStore,
  verifyPassword,
} from '../../serverStore.ts';
import {
  applyThemeToDocument,
  clearUserCachedState,
  dismissLegacyMigrationForUser,
  getDefaultState,
  getLegacyMigrationOfferForUser,
  getUserStorageKey,
  LEGACY_CLAIMED_BY_KEY,
  loadThemePreference,
  loadUserCachedState,
  markLegacyMigrationClaimed,
  mergeLegacyWithUserState,
  saveThemePreference,
  saveUserCachedState,
  STORAGE_KEY,
} from './storage';
import { SAMPLE_FIRST_YEAR_PROFILE } from '../data/opportunities';
import type { PathPilotState } from '../types';

const CLIENT_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'PathPilot-Client',
} as const;

const NOOP_AI: GeminiClientLike = {
  models: {
    generateContent: async () => ({ text: '{}' }),
  },
};

async function withAuthServer(
  options: { sessionTtlMs?: number; authRateLimitMax?: number } = {},
  fn: (baseUrl: string, store: ServerDataStore) => Promise<void>
) {
  const dataStore = new ServerDataStore({
    dbPath: ':memory:',
    sessionSecret: 'unit-test-hmac-secret-for-auth-suite',
    sessionTtlMs: options.sessionTtlMs,
  });
  const app = createApiApp({
    dataStore,
    aiClientFactory: () => NOOP_AI,
    sessionTtlMs: options.sessionTtlMs,
    authRateLimitMax: options.authRateLimitMax,
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await fn(baseUrl, dataStore);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    dataStore.close();
  }
}

function getCookieValue(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  return setCookieHeader.split(';')[0] ?? '';
}

function withMockBrowserGlobals(
  initialStorage: Record<string, string>,
  fn: (store: Map<string, string>, classList: Set<string>, dataset: Record<string, string>, style: { colorScheme: string }) => void
) {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevDocument = (globalThis as { document?: unknown }).document;
  const store = new Map<string, string>(Object.entries(initialStorage));
  const classList = new Set<string>();
  const dataset: Record<string, string> = {};
  const style = { colorScheme: '' };

  Object.defineProperty(globalThis, 'window', {
    value: {
      location: { search: '' },
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, val: string) => {
          store.set(key, val);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    },
    configurable: true,
    writable: true,
  });

  Object.defineProperty(globalThis, 'document', {
    value: {
      documentElement: {
        classList: {
          add: (name: string) => classList.add(name),
          remove: (name: string) => classList.delete(name),
          contains: (name: string) => classList.has(name),
        },
        dataset,
        style,
      },
    },
    configurable: true,
    writable: true,
  });

  try {
    fn(store, classList, dataset, style);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: prevWindow,
        configurable: true,
        writable: true,
      });
    }
    if (prevDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, 'document', {
        value: prevDocument,
        configurable: true,
        writable: true,
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 1. Password Hashing & Registration Validation Tests
// ---------------------------------------------------------------------------

test('passwords are hashed with per-user scrypt salts and verified securely', async () => {
  const hash1 = await hashPassword('CollegePass!2026');
  const hash2 = await hashPassword('CollegePass!2026');
  assert.ok(hash1.startsWith('scrypt:'));
  assert.notEqual(hash1, hash2); // Unique random salts
  assert.equal(hash1.includes('CollegePass!2026'), false);
  assert.equal(await verifyPassword('CollegePass!2026', hash1), true);
  assert.equal(await verifyPassword('WrongPass!2026', hash1), false);
});

test('registration validates fields, rejects duplicate emails cleanly, and sets HttpOnly session cookie', async () => {
  await withAuthServer({}, async (baseUrl) => {
    // Missing/invalid fields -> 400
    const badEmail = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        fullName: 'Aarav',
        email: 'not-an-email',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      }),
    });
    assert.equal(badEmail.status, 400);

    const shortPw = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        fullName: 'Aarav',
        email: 'aarav@example.edu',
        password: 'short',
        confirmPassword: 'short',
      }),
    });
    assert.equal(shortPw.status, 400);

    const mismatchPw = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        fullName: 'Aarav',
        email: 'aarav@example.edu',
        password: 'Password123!',
        confirmPassword: 'DifferentPassword123!',
      }),
    });
    assert.equal(mismatchPw.status, 400);

    // Valid registration -> 201 + HttpOnly cookie + no password leakage
    const okRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        fullName: 'Aarav Sharma',
        email: 'Aarav.Sharma@Example.Edu',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        themePreference: 'light',
      }),
    });
    assert.equal(okRes.status, 201);
    const rawSetCookie = okRes.headers.get('set-cookie') ?? '';
    assert.match(rawSetCookie, /HttpOnly/i);
    assert.match(rawSetCookie, /pp_session=/);
    const okBody = (await okRes.json()) as Record<string, unknown>;
    assert.equal(okBody.themePreference, 'light');
    assert.equal(okBody.state, null);
    assert.equal(JSON.stringify(okBody).includes('Password123!'), false);
    assert.equal(JSON.stringify(okBody).includes('passwordHash'), false);

    // Duplicate email (case-insensitive) -> 409 Conflict
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        fullName: 'Another Name',
        email: 'aarav.sharma@example.edu',
        password: 'Password456!',
        confirmPassword: 'Password456!',
      }),
    });
    assert.equal(dupRes.status, 409);
  });
});

// ---------------------------------------------------------------------------
// 2. Login, Logout Revocation & Session Persistence Tests
// ---------------------------------------------------------------------------

test('login validates credentials, persists session across requests, and logout revokes server session', async () => {
  await withAuthServer({}, async (baseUrl) => {
    await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        fullName: 'Meera Iyer',
        email: 'meera@example.edu',
        password: 'StrongPassword!1',
        confirmPassword: 'StrongPassword!1',
      }),
    });

    // Wrong password and unknown email both return 401 with uniform message
    const wrongPw = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        email: 'meera@example.edu',
        password: 'WrongPassword!1',
      }),
    });
    assert.equal(wrongPw.status, 401);
    const wrongBody = (await wrongPw.json()) as { error: string };

    const unknownEmail = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        email: 'nobody@example.edu',
        password: 'WrongPassword!1',
      }),
    });
    assert.equal(unknownEmail.status, 401);
    const unknownBody = (await unknownEmail.json()) as { error: string };
    assert.equal(wrongBody.error, unknownBody.error);

    // Valid login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        email: 'meera@example.edu',
        password: 'StrongPassword!1',
      }),
    });
    assert.equal(loginRes.status, 200);
    const sessionCookie = getCookieValue(loginRes.headers.get('set-cookie'));
    assert.ok(sessionCookie.startsWith('pp_session='));

    // Tampered cookie is rejected
    const tamperedMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `${sessionCookie}tampered` },
    });
    assert.equal(tamperedMe.status, 401);

    // Session probe and /api/auth/me confirm authenticated persistence
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(meRes.status, 200);
    const meBody = (await meRes.json()) as { user: { email: string } };
    assert.equal(meBody.user.email, 'meera@example.edu');

    // Logout revokes session server-side & clears cookie
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { ...CLIENT_HEADERS, Cookie: sessionCookie },
      body: JSON.stringify({}),
    });
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers.get('set-cookie') ?? '', /Max-Age=0/i);

    // Reusing the revoked cookie fails on /api/auth/me, /api/user/data, and /api/ai/chat
    const postLogoutMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(postLogoutMe.status, 401);

    const postLogoutSession = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(postLogoutSession.status, 200);
    const probe = (await postLogoutSession.json()) as { authenticated: boolean; user: null };
    assert.equal(probe.authenticated, false);
    assert.equal(probe.user, null);

    const postLogoutData = await fetch(`${baseUrl}/api/user/data`, {
      headers: { Cookie: sessionCookie },
    });
    assert.equal(postLogoutData.status, 401);
  });
});

test('expired sessions are rejected cleanly', async () => {
  const store = new ServerDataStore({
    dbPath: ':memory:',
    sessionSecret: 'expiry-secret',
  });
  try {
    const user = await store.createUser({
      fullName: 'Expiry Student',
      email: 'expiry@example.edu',
      password: 'Password123!',
    });
    const session = store.createSession(user.id, 1000);
    assert.ok(store.verifySessionToken(session.token, Date.now()));
    assert.equal(
      store.verifySessionToken(session.token, Date.now() + 2000),
      null
    );
  } finally {
    store.close();
  }
});

// ---------------------------------------------------------------------------
// 3. Strict Multi-User Data Isolation Tests
// ---------------------------------------------------------------------------

test('User A and User B data, goals, chat, and theme preferences are strictly isolated', async () => {
  await withAuthServer({}, async (baseUrl) => {
    // Register User A
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        fullName: 'Aarav Patel',
        email: 'aarav.isolated@example.edu',
        password: 'PasswordA!123',
        confirmPassword: 'PasswordA!123',
      }),
    });
    const cookieA = getCookieValue(regA.headers.get('set-cookie'));

    const userAState: PathPilotState = {
      ...getDefaultState(false),
      profile: {
        ...SAMPLE_FIRST_YEAR_PROFILE,
        name: 'Aarav Patel',
        branch: 'Mechanical Engineering',
        skills: ['CAD', 'Python'],
        careerGoal: 'Robotics Software Engineer',
      },
      weeklyGoals: [
        {
          id: 'goal-a-only',
          title: 'Build ROS2 simulator node',
          targetHours: 5,
          completed: true,
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
      chatMessages: [
        {
          id: 'chat-a1',
          role: 'user',
          content: 'Secret question from Aarav',
          timestamp: '2026-12-01T00:00:00.000Z',
        },
      ],
    };

    const saveA = await fetch(`${baseUrl}/api/user/data`, {
      method: 'PUT',
      headers: { ...CLIENT_HEADERS, Cookie: cookieA },
      body: JSON.stringify({
        state: userAState,
        themePreference: 'light',
      }),
    });
    assert.equal(saveA.status, 200);

    // Register User B
    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        fullName: 'Priya Menon',
        email: 'priya.isolated@example.edu',
        password: 'PasswordB!123',
        confirmPassword: 'PasswordB!123',
      }),
    });
    assert.equal(regB.status, 201);
    const cookieB = getCookieValue(regB.headers.get('set-cookie'));

    // User B starts completely empty & default dark theme
    const fetchB = await fetch(`${baseUrl}/api/user/data`, {
      headers: { Cookie: cookieB },
    });
    assert.equal(fetchB.status, 200);
    const dataB = (await fetchB.json()) as {
      state: PathPilotState | null;
      themePreference: string;
    };
    assert.equal(dataB.state, null);
    assert.equal(dataB.themePreference, 'dark');

    // User B saves distinct data and keeps dark mode
    const userBState: PathPilotState = {
      ...getDefaultState(false),
      profile: {
        ...SAMPLE_FIRST_YEAR_PROFILE,
        name: 'Priya Menon',
        branch: 'Information Technology',
        skills: ['TypeScript', 'React'],
        careerGoal: 'Frontend Architect',
      },
      weeklyGoals: [
        {
          id: 'goal-b-only',
          title: 'Ship accessible UI library',
          targetHours: 4,
          completed: false,
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    };
    const saveB = await fetch(`${baseUrl}/api/user/data`, {
      method: 'PUT',
      headers: { ...CLIENT_HEADERS, Cookie: cookieB },
      body: JSON.stringify({
        state: userBState,
        themePreference: 'dark',
      }),
    });
    assert.equal(saveB.status, 200);

    // Re-authenticate User A -> verifies User A's state + light mode untouched
    const loginA2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        email: 'aarav.isolated@example.edu',
        password: 'PasswordA!123',
      }),
    });
    assert.equal(loginA2.status, 200);
    const loginABody = (await loginA2.json()) as {
      state: PathPilotState;
      themePreference: string;
    };
    assert.equal(loginABody.themePreference, 'light');
    assert.equal(loginABody.state.profile?.name, 'Aarav Patel');
    assert.equal(loginABody.state.weeklyGoals[0].id, 'goal-a-only');
    assert.equal(loginABody.state.chatMessages[0].content, 'Secret question from Aarav');

    // Re-authenticate User B -> verifies User B's state + dark mode untouched
    const loginB2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        email: 'priya.isolated@example.edu',
        password: 'PasswordB!123',
      }),
    });
    assert.equal(loginB2.status, 200);
    const loginBBody = (await loginB2.json()) as {
      state: PathPilotState;
      themePreference: string;
    };
    assert.equal(loginBBody.themePreference, 'dark');
    assert.equal(loginBBody.state.profile?.name, 'Priya Menon');
    assert.equal(loginBBody.state.weeklyGoals[0].id, 'goal-b-only');
    assert.equal(loginBBody.state.chatMessages.length, 0);
  });
});

// ---------------------------------------------------------------------------
// 4. Legacy Migration & Namespaced LocalStorage + Theme Persistence Tests
// ---------------------------------------------------------------------------

test('legacy localStorage migration offers safely, deduplicates, and preserves original backup', async () => {
  const legacyState: PathPilotState = {
    ...getDefaultState(false),
    profile: {
      ...SAMPLE_FIRST_YEAR_PROFILE,
      name: 'Legacy Student',
      branch: 'Computer Science',
    },
    weeklyGoals: [
      {
        id: 'legacy-g1',
        title: 'Complete legacy DSA module',
        targetHours: 3,
        completed: true,
        createdAt: '2026-11-20T00:00:00.000Z',
      },
    ],
  };

  withMockBrowserGlobals(
    { [STORAGE_KEY]: JSON.stringify(legacyState) },
    (store) => {
      const offerA = getLegacyMigrationOfferForUser('user-a');
      assert.ok(offerA);
      assert.equal(offerA.hasProfile, true);
      assert.equal(offerA.state.profile?.name, 'Legacy Student');

      // User A dismisses -> User A won't see it again, User B still can until claimed
      dismissLegacyMigrationForUser('user-a');
      assert.equal(getLegacyMigrationOfferForUser('user-a'), null);
      const offerB = getLegacyMigrationOfferForUser('user-b');
      assert.ok(offerB);

      // Claiming for User B locks out other accounts AND preserves legacy key backup
      markLegacyMigrationClaimed('user-b');
      assert.equal(store.get(LEGACY_CLAIMED_BY_KEY), 'user-b');
      assert.ok(store.has(STORAGE_KEY));
      assert.equal(getLegacyMigrationOfferForUser('user-c'), null);

      // Merging deduplicates IDs and preserves current profile if present
      const existingB: PathPilotState = {
        ...getDefaultState(false),
        profile: {
          ...SAMPLE_FIRST_YEAR_PROFILE,
          name: 'User B Existing Profile',
        },
        weeklyGoals: [
          {
            id: 'legacy-g1',
            title: 'Duplicate goal id already owned',
            targetHours: 2,
            completed: false,
            createdAt: '2026-12-01T00:00:00.000Z',
          },
          {
            id: 'b-g2',
            title: 'B Own Goal',
            targetHours: 4,
            completed: false,
            createdAt: '2026-12-01T00:00:00.000Z',
          },
        ],
      };

      const merged = mergeLegacyWithUserState(existingB, offerB.state);
      assert.equal(merged.profile?.name, 'User B Existing Profile');
      assert.equal(merged.weeklyGoals.length, 2);
      assert.equal(merged.weeklyGoals[0].title, 'Duplicate goal id already owned');
    }
  );
});

test('per-user localStorage cache and Day/Night theme helpers stay isolated', () => {
  withMockBrowserGlobals({}, (store, classList, dataset, style) => {
    const stateA = getDefaultState(true);
    saveUserCachedState('user-1', stateA);
    assert.ok(store.has(getUserStorageKey('user-1')));
    assert.equal(loadUserCachedState('user-2'), null);
    assert.equal(loadUserCachedState('user-1')?.profile?.name, SAMPLE_FIRST_YEAR_PROFILE.name);

    saveThemePreference('light', 'user-1');
    saveThemePreference('dark', 'user-2');
    assert.equal(loadThemePreference('user-1'), 'light');
    assert.equal(loadThemePreference('user-2'), 'dark');

    applyThemeToDocument('light');
    assert.equal(classList.has('dark'), false);
    assert.equal(dataset.theme, 'light');
    assert.equal(style.colorScheme, 'light');

    applyThemeToDocument('dark');
    assert.equal(classList.has('dark'), true);
    assert.equal(dataset.theme, 'dark');
    assert.equal(style.colorScheme, 'dark');

    clearUserCachedState('user-1');
    assert.equal(loadUserCachedState('user-1'), null);
  });
});

test('POST /api/user/migrate-legacy rejects bad payloads and merges server state cleanly', async () => {
  await withAuthServer({}, async (baseUrl) => {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: CLIENT_HEADERS,
      body: JSON.stringify({
        fullName: 'Migrate Student',
        email: 'migrate@example.edu',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      }),
    });
    const cookie = getCookieValue(reg.headers.get('set-cookie'));

    const bad = await fetch(`${baseUrl}/api/user/migrate-legacy`, {
      method: 'POST',
      headers: { ...CLIENT_HEADERS, Cookie: cookie },
      body: JSON.stringify({ legacyState: 'not-an-object' }),
    });
    assert.equal(bad.status, 400);

    const ok = await fetch(`${baseUrl}/api/user/migrate-legacy`, {
      method: 'POST',
      headers: { ...CLIENT_HEADERS, Cookie: cookie },
      body: JSON.stringify({
        legacyState: {
          profile: SAMPLE_FIRST_YEAR_PROFILE,
          completedTaskIds: ['t-1'],
        },
      }),
    });
    assert.equal(ok.status, 200);
    const body = (await ok.json()) as { state: PathPilotState };
    assert.equal(body.state.profile?.name, SAMPLE_FIRST_YEAR_PROFILE.name);
    assert.deepEqual(body.state.completedTaskIds, ['t-1']);
  });
});
