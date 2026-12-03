import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAiResponseCache,
  discoverCareersApi,
  generateProjectsApi,
  generateRoadmapApi,
  isAbortError,
  sendAgentChatApi,
} from './api';
import { SAMPLE_FIRST_YEAR_PROFILE } from '../data/opportunities';
import type { CareerPath, ChatMessage, StudentProfile } from '../types';

async function withMockFetch(
  handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
  fn: () => Promise<void>
) {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = handler as typeof fetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = prevFetch;
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('discoverCareersApi validates profile locally and normalizes returned career paths', async () => {
  await assert.rejects(
    () =>
      discoverCareersApi({
        ...SAMPLE_FIRST_YEAR_PROFILE,
        branch: '  ',
      }),
    /Student profile is incomplete/
  );

  await withMockFetch(
    async () =>
      jsonResponse({
        careers: [
          {
            id: 'swe',
            title: 'Software Engineer',
            tagline: 'Build apps',
            requiredSkills: ['Git', 123],
          },
          { id: '', title: 'Invalid Missing Id' },
          { id: 'cloud', title: 'Cloud Engineer', requiredSkills: ['Linux'] },
          { id: 'ai', title: 'AI Engineer', requiredSkills: ['Python'] },
          { id: 'extra', title: 'Extra 4th Career', requiredSkills: ['Rust'] },
        ],
      }),
    async () => {
      const careers = await discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE);
      assert.equal(careers.length, 3);
      assert.deepEqual(careers[0].requiredSkills, ['Git']);
      assert.deepEqual(careers[0].entryRoles, []);
    }
  );
});

test('discoverCareersApi rejects empty, malformed JSON, and HTTP error responses cleanly', async () => {
  await withMockFetch(async () => jsonResponse({}), async () => {
    await assert.rejects(
      () => discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE),
      /no career recommendations/i
    );
  });

  await withMockFetch(
    async () => new Response('<html>Bad Gateway</html>', { status: 200 }),
    async () => {
      await assert.rejects(
        () => discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE),
        /unexpected non-JSON response/i
      );
    }
  );

  await withMockFetch(
    async () => new Response('', { status: 200 }),
    async () => {
      await assert.rejects(
        () => discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE),
        /empty response/i
      );
    }
  );

  await withMockFetch(
    async () => jsonResponse({ error: 'Daily free-tier Gemini AI quota limit reached.' }, 429),
    async () => {
      await assert.rejects(
        () => discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE),
        /quota limit reached/i
      );
    }
  );
});

test('generateRoadmapApi validates inputs and normalizes partial roadmap payloads', async () => {
  await assert.rejects(
    () =>
      generateRoadmapApi({
        profile: SAMPLE_FIRST_YEAR_PROFILE,
        careerTitle: '   ',
        missingSkills: [],
      }),
    /Profile and target career title are required/
  );

  await withMockFetch(
    async () =>
      jsonResponse({
        roadmap: {
          careerTitle: '',
          overview: 'Step-by-step plan',
          estimatedWeeks: 1,
          weeks: [
            {
              weekNumber: 1,
              title: 'Web Foundations',
              focusOutcome: 'Build first page',
              topics: ['HTML', 'CSS'],
              dailyTasks: [
                { id: 't1', dayLabel: 'Day 1', task: 'Create layout', durationMinutes: 45 },
              ],
            },
          ],
        },
      }),
    async () => {
      const roadmap = await generateRoadmapApi({
        profile: SAMPLE_FIRST_YEAR_PROFILE,
        careerTitle: 'Full-Stack Developer',
        missingSkills: ['React'],
      });
      assert.equal(roadmap.careerTitle, 'Full-Stack Developer');
      assert.equal(roadmap.weeks.length, 1);
      assert.equal(roadmap.weeks[0].dailyTasks[0].id, 't1');
    }
  );

  await withMockFetch(
    async () => jsonResponse({ roadmap: { careerTitle: 'SWE', weeks: [] } }),
    async () => {
      await assert.rejects(
        () =>
          generateRoadmapApi({
            profile: SAMPLE_FIRST_YEAR_PROFILE,
            careerTitle: 'Full-Stack Developer',
            missingSkills: [],
          }),
        /incomplete roadmap/i
      );
    }
  );
});

test('generateProjectsApi validates inputs and normalizes project responses', async () => {
  await assert.rejects(
    () =>
      generateProjectsApi({
        profile: null as unknown as StudentProfile,
        careerTitle: 'SWE',
        missingSkills: [],
      }),
    /Profile and target career title are required/
  );

  await withMockFetch(
    async () =>
      jsonResponse({
        projects: [
          {
            id: 'p1',
            title: 'Issue Tracker CLI',
            level: 'Beginner',
            summary: 'Track tasks locally',
            skillsApplied: ['Python'],
            deliverables: ['README', 'Tests'],
            estimatedHours: 6,
            whyItMatters: 'Great first repo',
          },
          {
            id: 'p2',
            title: 'Unknown Difficulty Project',
            level: 'Unknown',
            estimatedHours: -2,
          },
        ],
      }),
    async () => {
      const projects = await generateProjectsApi({
        profile: SAMPLE_FIRST_YEAR_PROFILE,
        careerTitle: 'SWE',
        missingSkills: ['TypeScript'],
      });
      assert.equal(projects.length, 2);
      assert.equal(projects[1].level, 'Beginner');
      assert.equal(projects[1].estimatedHours, 0);
      assert.deepEqual(projects[1].deliverables, []);
    }
  );
});

test('sendAgentChatApi validates non-empty messages, sanitizes history, trims payload bloat, and rejects blank replies', async () => {
  await assert.rejects(
    () =>
      sendAgentChatApi({
        profile: SAMPLE_FIRST_YEAR_PROFILE,
        activeCareer: null,
        skillGap: null,
        messages: [],
        userMessage: '   ',
      }),
    /Message cannot be empty/
  );

  let capturedBody: {
    messages?: unknown[];
    activeCareer?: Record<string, unknown> | null;
  } | null = null;
  const fullCareer: CareerPath = {
    id: 'swe',
    title: 'Software Engineer',
    tagline: 'Build web apps',
    matchReason: 'Long rationale that chat route does not need',
    dayInTheLife: 'Long narrative that chat route does not need',
    entryRoles: ['Junior SWE'],
    requiredSkills: ['TypeScript', 'Git'],
    growthOutlook: 'High',
    typicalTimeline: '6 months',
  };
  const longHistory: ChatMessage[] = Array.from({ length: 12 }, (_, idx) => ({
    id: `m-${idx}`,
    role: idx % 2 === 0 ? 'user' : 'assistant',
    content: `Msg ${idx}`,
    timestamp: '2026-12-01',
  }));

  await withMockFetch(
    async (_input, init) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as typeof capturedBody;
      return jsonResponse({ reply: 'Focus on React and TypeScript this week.' });
    },
    async () => {
      const reply = await sendAgentChatApi({
        profile: SAMPLE_FIRST_YEAR_PROFILE,
        activeCareer: fullCareer,
        skillGap: null,
        messages: longHistory,
        userMessage: 'What next?',
      });
      assert.equal(reply, 'Focus on React and TypeScript this week.');
      assert.equal(capturedBody?.messages?.length, 8);
      assert.deepEqual(capturedBody?.activeCareer, {
        title: 'Software Engineer',
        requiredSkills: ['TypeScript', 'Git'],
      });
    }
  );

  await withMockFetch(async () => jsonResponse({ reply: '   ' }), async () => {
    await assert.rejects(
      () =>
        sendAgentChatApi({
          profile: SAMPLE_FIRST_YEAR_PROFILE,
          activeCareer: null,
          skillGap: null,
          messages: [],
          userMessage: 'Hello',
        }),
      /empty reply/i
    );
  });
});

test('API client deduplicates concurrent requests, supports session cache + forceRefresh, and handles AbortController', async () => {
  clearAiResponseCache();
  let fetchCount = 0;

  await withMockFetch(
    async () => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 15));
      return jsonResponse({
        careers: [
          {
            id: 'swe',
            title: 'Software Engineer',
            requiredSkills: ['TypeScript'],
          },
        ],
      });
    },
    async () => {
      const [first, second] = await Promise.all([
        discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE, { useCache: true }),
        discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE, { useCache: true }),
      ]);
      assert.equal(fetchCount, 1);
      assert.deepEqual(first, second);

      // Cached hit does not hit network again
      const third = await discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE, {
        useCache: true,
      });
      assert.equal(fetchCount, 1);
      assert.equal(third[0].id, 'swe');

      // forceRefresh bypasses cache
      await discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE, {
        useCache: true,
        forceRefresh: true,
      });
      assert.equal(fetchCount, 2);

      // Changing semester yields distinct cache key
      await discoverCareersApi(
        { ...SAMPLE_FIRST_YEAR_PROFILE, semester: 'Semester 3' },
        { useCache: true }
      );
      assert.equal(fetchCount, 3);
    }
  );

  clearAiResponseCache();

  // AbortController cancellation
  await withMockFetch(
    async (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      }),
    async () => {
      const controller = new AbortController();
      const pending = generateProjectsApi(
        {
          profile: SAMPLE_FIRST_YEAR_PROFILE,
          careerTitle: 'SWE',
          missingSkills: ['React'],
        },
        { signal: controller.signal }
      );
      controller.abort();
      await assert.rejects(pending, (err) => isAbortError(err));
    }
  );

  // Network error yields friendly user-facing error message
  await withMockFetch(
    async () => {
      throw new TypeError('Failed to fetch');
    },
    async () => {
      await assert.rejects(
        () => discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE),
        /Unable to reach PathPilot AI server/i
      );
    }
  );

  // Non-object JSON response ("null") is rejected cleanly
  await withMockFetch(
    async () => new Response('null', { status: 200 }),
    async () => {
      await assert.rejects(
        () => discoverCareersApi(SAMPLE_FIRST_YEAR_PROFILE),
        /unexpected non-JSON response/i
      );
    }
  );
});

