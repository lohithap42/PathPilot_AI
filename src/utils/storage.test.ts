import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearPersistedState,
  flushPersistedState,
  getDefaultState,
  isAutostartRequested,
  loadPersistedState,
  sanitizePersistedState,
  savePersistedState,
  scheduleSavePersistedState,
  STORAGE_KEY,
} from './storage';
import { INITIAL_WEEKLY_GOALS, SAMPLE_FIRST_YEAR_PROFILE } from '../data/opportunities';
import type { PathPilotState } from '../types';

function withMockWindow(
  options: {
    search?: string;
    initialStorage?: Record<string, string>;
    throwOnGet?: boolean;
    throwOnSet?: boolean;
    throwOnRemove?: boolean;
    onSet?: () => void;
  },
  fn: (store: Map<string, string>) => void
) {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const store = new Map<string, string>(
    Object.entries(options.initialStorage ?? {})
  );

  const mockWindow = {
    location: { search: options.search ?? '' },
    localStorage: {
      getItem(key: string) {
        if (options.throwOnGet) throw new Error('SecurityError');
        return store.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        if (options.throwOnSet) throw new Error('QuotaExceededError');
        options.onSet?.();
        store.set(key, value);
      },
      removeItem(key: string) {
        if (options.throwOnRemove) throw new Error('SecurityError');
        store.delete(key);
      },
    },
  };

  Object.defineProperty(globalThis, 'window', {
    value: mockWindow,
    configurable: true,
    writable: true,
  });

  try {
    fn(store);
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
  }
}

test('getDefaultState returns clean defaults and fresh weeklyGoals copies', () => {
  const base = getDefaultState(false);
  assert.equal(base.profile, null);
  assert.deepEqual(base.discoveredCareers, []);
  assert.equal(base.weeklyGoals.length, INITIAL_WEEKLY_GOALS.length);

  base.weeklyGoals[0].completed = true;
  const second = getDefaultState(false);
  assert.equal(second.weeklyGoals[0].completed, false);

  const auto = getDefaultState(true);
  assert.equal(auto.profile?.name, SAMPLE_FIRST_YEAR_PROFILE.name);
});

test('isAutostartRequested detects autostart=1 query parameter cleanly', () => {
  assert.equal(isAutostartRequested(), false);

  withMockWindow({ search: '?autostart=1' }, () => {
    assert.equal(isAutostartRequested(), true);
  });

  withMockWindow({ search: '?autostart=0&tab=careers' }, () => {
    assert.equal(isAutostartRequested(), false);
  });
});

test('sanitizePersistedState recovers safely from empty, invalid JSON, and non-object JSON payloads', () => {
  const defaultExpected = getDefaultState(false);

  for (const bad of [null, '', '   ', '{not-json', 'null', '123', '"hello"', '[]', 'true']) {
    const result = sanitizePersistedState(bad, false);
    assert.equal(result.profile, null);
    assert.deepEqual(result.discoveredCareers, []);
    assert.equal(result.roadmap, null);
    assert.equal(result.weeklyGoals.length, defaultExpected.weeklyGoals.length);
  }

  const autostartFromCorrupt = sanitizePersistedState('{bad-json', true);
  assert.equal(autostartFromCorrupt.profile?.name, SAMPLE_FIRST_YEAR_PROFILE.name);
});

test('sanitizePersistedState preserves valid user data across full roundtrip', () => {
  const validState: PathPilotState = {
    profile: {
      name: 'Priya Nair',
      educationLevel: 'Postgraduate (Master)',
      degree: 'M.Tech',
      branch: 'Data Science',
      year: '1st Year',
      semester: 'Semester 2',
      interests: ['Applied AI & ML'],
      skills: ['Python', 'SQL'],
      careerGoal: 'Build ML pipelines',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    discoveredCareers: [
      {
        id: 'ml-eng',
        title: 'ML Engineer',
        tagline: 'Productionize ML models',
        matchReason: 'Strong Python + SQL base',
        dayInTheLife: 'Train and deploy models',
        entryRoles: ['Junior ML Engineer'],
        requiredSkills: ['Python', 'SQL', 'PyTorch'],
        growthOutlook: 'High',
        typicalTimeline: '6-9 months',
      },
    ],
    selectedCareerId: 'ml-eng',
    roadmap: {
      careerTitle: 'ML Engineer',
      overview: 'Focused 12-week plan',
      estimatedWeeks: 1,
      generatedAt: '2026-12-01T00:00:00.000Z',
      weeks: [
        {
          weekNumber: 1,
          title: 'PyTorch Basics',
          focusOutcome: 'Train first classifier',
          topics: ['Tensors', 'Autograd'],
          dailyTasks: [
            {
              id: 'w1-d1',
              dayLabel: 'Day 1',
              task: 'Run tensor notebook',
              durationMinutes: 45,
            },
          ],
        },
      ],
    },
    completedTaskIds: ['w1-d1'],
    projects: [
      {
        id: 'proj-1',
        title: 'Classifier API',
        level: 'Intermediate',
        summary: 'Serve model via FastAPI',
        skillsApplied: ['Python', 'PyTorch'],
        deliverables: ['API server', 'Tests'],
        estimatedHours: 12,
        whyItMatters: 'End-to-end deployment skill',
      },
    ],
    projectsCareerTitle: 'ML Engineer',
    projectStatuses: { 'proj-1': 'in_progress' },
    projectEvidence: {
      'proj-1': {
        repoUrl: 'https://github.com/priya/classifier-api',
        demoUrl: 'https://classifier.example.com/',
        notes: 'Tested with 94% precision on validation set.',
        updatedAt: '2026-12-01T00:00:00.000Z',
      },
    },
    weeklyGoals: [
      {
        id: 'custom-g1',
        title: 'Read 2 ML papers',
        targetHours: 4,
        completed: true,
        createdAt: '2026-12-01T00:00:00.000Z',
        semesterContext: '1st Year · Semester 2',
      },
    ],
    opportunityStatuses: { 'opp-gsoc': 'saved' },
    customOpportunities: [
      {
        id: 'custom-opp-1',
        title: 'Campus AI Hack',
        organization: 'AI Club',
        category: 'Hackathon',
        verification: 'sample',
        verificationNote: 'Local entry',
        deadlineLabel: 'Next month',
        eligibility: 'All students',
        description: '48h build sprint',
        tags: ['AI'],
        isCustom: true,
      },
    ],
    chatMessages: [
      {
        id: 'm1',
        role: 'user',
        content: 'What should I study next?',
        timestamp: '2026-12-01T00:00:00.000Z',
      },
    ],
  };

  const restored = sanitizePersistedState(JSON.stringify(validState), false);
  assert.deepEqual(restored, validState);
});

test('sanitizePersistedState recovers from partial and corrupted nested fields', () => {
  const corrupted = JSON.stringify({
    profile: {
      name: 123,
      educationLevel: 'Bogus Level',
      degree: null,
      branch: 'ECE',
      year: '2nd Year',
      interests: ['Robotics', 99, null],
      skills: 'not-an-array',
      careerGoal: undefined,
    },
    discoveredCareers: [
      null,
      { id: 'ok', title: 'Embedded Engineer', requiredSkills: ['C', 42] },
      { id: '', title: 'Bad Career', requiredSkills: [] },
    ],
    selectedCareerId: 999,
    roadmap: {
      careerTitle: '',
      weeks: [
        {
          weekNumber: 1,
          title: 'Intro',
          dailyTasks: [
            null,
            { id: 't1', dayLabel: 'Day 1', task: 'Blink LED', durationMinutes: 'fast' },
            { id: 't2', task: '' },
          ],
        },
      ],
    },
    completedTaskIds: ['t1', 42, null],
    projects: [
      null,
      { id: 'p1', title: 'Sensor Node', level: 'Master', estimatedHours: -3 },
    ],
    projectStatuses: { p1: 'invalid_status', p2: 'completed' },
    weeklyGoals: [null, { id: '', title: 'Invalid' }],
    opportunityStatuses: ['not-an-object'],
    customOpportunities: [
      null,
      { id: 'c1', title: 'Local Hack', category: 'UnknownCat', tags: ['Web', 1] },
    ],
    chatMessages: [
      { id: 'm1', role: 'user', content: 'Hi' },
      { id: 'm2', role: 'assistant' },
      { id: 'm3', role: 'system', content: 'Invalid role' },
      null,
    ],
  });

  const clean = sanitizePersistedState(corrupted, false);
  assert.equal(clean.profile?.name, 'Student');
  assert.equal(clean.profile?.educationLevel, 'Undergraduate (Bachelor)');
  assert.equal(clean.profile?.degree, '');
  assert.equal(clean.profile?.branch, 'ECE');
  assert.deepEqual(clean.profile?.interests, ['Robotics']);
  assert.deepEqual(clean.profile?.skills, []);

  assert.equal(clean.discoveredCareers.length, 1);
  assert.deepEqual(clean.discoveredCareers[0].requiredSkills, ['C']);
  assert.equal(clean.selectedCareerId, null);

  assert.ok(clean.roadmap);
  assert.equal(clean.roadmap.weeks[0].dailyTasks.length, 1);
  assert.equal(clean.roadmap.weeks[0].dailyTasks[0].durationMinutes, 30);
  assert.deepEqual(clean.completedTaskIds, ['t1']);

  assert.equal(clean.projects.length, 1);
  assert.equal(clean.projects[0].level, 'Beginner');
  assert.equal(clean.projects[0].estimatedHours, 0);
  assert.deepEqual(clean.projectStatuses, { p2: 'completed' });

  // Corrupted weeklyGoals falls back cleanly to defaults
  assert.equal(clean.weeklyGoals.length, INITIAL_WEEKLY_GOALS.length);
  assert.deepEqual(clean.opportunityStatuses, {});
  assert.equal(clean.customOpportunities.length, 1);
  assert.equal(clean.customOpportunities[0].category, 'Hackathon');
  assert.deepEqual(clean.customOpportunities[0].tags, ['Web']);

  assert.equal(clean.chatMessages.length, 1);
  assert.equal(clean.chatMessages[0].id, 'm1');
});

test('sanitizePersistedState handles array profile without crashing', () => {
  const result = sanitizePersistedState(
    JSON.stringify({ profile: ['bad'] }),
    false
  );
  assert.equal(result.profile, null);

  const resultAuto = sanitizePersistedState(
    JSON.stringify({ profile: ['bad'] }),
    true
  );
  assert.equal(resultAuto.profile?.name, SAMPLE_FIRST_YEAR_PROFILE.name);
});

test('loadPersistedState, savePersistedState, and clearPersistedState roundtrip and survive storage errors', () => {
  withMockWindow({ search: '' }, (store) => {
    const state = getDefaultState(true);
    savePersistedState(state);
    assert.ok(store.has(STORAGE_KEY));

    const loaded = loadPersistedState();
    assert.equal(loaded.profile?.name, SAMPLE_FIRST_YEAR_PROFILE.name);

    clearPersistedState();
    assert.equal(store.has(STORAGE_KEY), false);
    assert.equal(loadPersistedState().profile, null);
  });

  // Errors from localStorage (quota exceeded / blocked storage) must not throw
  withMockWindow(
    { search: '?autostart=1', throwOnGet: true, throwOnSet: true, throwOnRemove: true },
    () => {
      assert.doesNotThrow(() => savePersistedState(getDefaultState(true)));
      assert.doesNotThrow(() => clearPersistedState());
      const fallback = loadPersistedState();
      assert.equal(fallback.profile?.name, SAMPLE_FIRST_YEAR_PROFILE.name);
    }
  );
});

test('savePersistedState deduplicates identical payloads and scheduleSavePersistedState coalesces rapid updates', () => {
  let writeCount = 0;
  withMockWindow(
    {
      search: '',
      onSet: () => {
        writeCount += 1;
      },
    },
    (store) => {
      const state = getDefaultState(true);
      savePersistedState(state);
      savePersistedState(state);
      assert.equal(writeCount, 1);

      const updated1 = { ...state, selectedCareerId: 'swe' };
      const updated2 = { ...state, selectedCareerId: 'ai-eng' };
      scheduleSavePersistedState(updated1, 1000);
      scheduleSavePersistedState(updated2, 1000);
      assert.equal(writeCount, 1);

      flushPersistedState();
      assert.equal(writeCount, 2);

      const saved = JSON.parse(store.get(STORAGE_KEY) ?? '{}') as PathPilotState;
      assert.equal(saved.selectedCareerId, 'ai-eng');
      clearPersistedState();
    }
  );
});

test('sanitizePersistedState preserves explicit empty weeklyGoals array and deduplicates completedTaskIds', () => {
  const clearedGoalsRaw = JSON.stringify({
    weeklyGoals: [],
    completedTaskIds: ['t1', 't1', '  ', 't2', 99],
  });

  const restored = sanitizePersistedState(clearedGoalsRaw, false);
  assert.deepEqual(restored.weeklyGoals, []);
  assert.deepEqual(restored.completedTaskIds, ['t1', 't2']);
});

test('sanitizePersistedState sanitizes projectEvidence URLs and caps oversized fields', () => {
  const raw = JSON.stringify({
    profile: {
      name: 'Sam',
      educationLevel: 'Undergraduate (Bachelor)',
      degree: 'B.Tech',
      branch: 'CSE',
      year: '2nd Year',
      semester: 123,
      interests: ['Web'],
      skills: ['TypeScript'],
      careerGoal: 'Frontend',
    },
    projectEvidence: {
      p1: {
        repoUrl: 'javascript:alert(1)',
        demoUrl: 'https://demo.example.com',
        notes: 'N'.repeat(1500),
        updatedAt: '2026-12-01',
      },
      p2: {
        repoUrl: 'https://github.com/example/repo',
        demoUrl: 'data:text/html,<script>',
        notes: '   ',
      },
      p3: null,
    },
  });

  const clean = sanitizePersistedState(raw, false);
  assert.equal(clean.profile?.semester, undefined);
  assert.equal(clean.projectEvidence.p1.repoUrl, undefined);
  assert.equal(clean.projectEvidence.p1.demoUrl, 'https://demo.example.com/');
  assert.equal(clean.projectEvidence.p1.notes.length, 600);
  assert.equal(clean.projectEvidence.p2.repoUrl, 'https://github.com/example/repo');
  assert.equal(clean.projectEvidence.p2.demoUrl, undefined);
  assert.equal('p3' in clean.projectEvidence, false);
});


