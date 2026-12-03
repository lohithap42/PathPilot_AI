import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeCareerReadinessEvidence,
  analyzeSkillGap,
  calculateDashboardProgress,
  computePersonalizedNextAction,
  createUniqueId,
  evaluateOpportunityMatch,
  filterOpportunities,
  formatProjectsMarkdown,
  formatRoadmapMarkdown,
  generatePortfolioProjectDescription,
  generateSemesterWeeklyGoals,
  getAcademicTimelineContext,
  inferDefaultSemesterForYear,
  isCareerPlanStale,
  isEducationLevel,
  isOpportunityCategory,
  isOpportunityTrackingStatus,
  isProjectStatus,
  mergeUniqueListItems,
  normalizeCareerPaths,
  normalizeCareerProjects,
  normalizeLearningRoadmap,
  normalizeSkill,
  parseCommaSeparatedList,
  parseSemesterNumber,
  resolveSelectedCareerId,
  validateStudentProfile,
} from './careerLogic';
import type {
  CareerPath,
  CareerProject,
  LearningRoadmap,
  Opportunity,
  ProjectStatus,
  StudentProfile,
} from '../types';

// ---------------------------------------------------------------------------
// Skill normalization & parsing
// ---------------------------------------------------------------------------

test('normalizeSkill normalizes casing, whitespace, and known aliases', () => {
  assert.equal(normalizeSkill('  React.js '), 'react');
  assert.equal(normalizeSkill('ReactJS'), 'react');
  assert.equal(normalizeSkill('JS'), 'javascript');
  assert.equal(normalizeSkill('Python 3'), 'python');
  assert.equal(normalizeSkill('DSA'), 'data structures and algorithms');
  assert.equal(normalizeSkill('  Git   &   GitHub '), 'git');
  assert.equal(normalizeSkill('C++'), 'cpp');
});

test('normalizeSkill handles empty strings and unexpected non-string inputs safely', () => {
  assert.equal(normalizeSkill('   '), '');
  assert.equal(normalizeSkill(''), '');
  assert.equal(normalizeSkill(null as unknown as string), '');
  assert.equal(normalizeSkill(undefined as unknown as string), '');
  assert.equal(normalizeSkill(42 as unknown as string), '');
});

test('parseCommaSeparatedList deduplicates equivalent skills and skips blanks', () => {
  const result = parseCommaSeparatedList('Python, python 3, React.js, , SQL,  ');
  assert.deepEqual(result, ['Python', 'React.js', 'SQL']);
});

test('parseCommaSeparatedList returns empty array for empty, delimiter-only, or non-string inputs', () => {
  assert.deepEqual(parseCommaSeparatedList(''), []);
  assert.deepEqual(parseCommaSeparatedList(' , ,   , '), []);
  assert.deepEqual(parseCommaSeparatedList(null as unknown as string), []);
  assert.deepEqual(parseCommaSeparatedList(undefined as unknown as string), []);
});

// ---------------------------------------------------------------------------
// Career discovery normalization & selection logic
// ---------------------------------------------------------------------------

test('normalizeCareerPaths normalizes valid paths, caps at 3, and deduplicates IDs', () => {
  const raw = [
    {
      id: 'swe',
      title: '  Software Engineer  ',
      tagline: 'Build scalable web systems',
      matchReason: 'Matches Python & JS',
      dayInTheLife: 'Write & review PRs',
      entryRoles: ['Junior SWE', '', 123],
      requiredSkills: ['TypeScript', 'Git'],
      growthOutlook: 'High',
      typicalTimeline: '6 months',
    },
    {
      id: 'swe',
      title: 'Backend Engineer',
      requiredSkills: ['Node.js', 'SQL'],
    },
    {
      id: 'ml',
      title: 'ML Engineer',
      requiredSkills: ['Python', 'PyTorch'],
    },
    {
      id: 'extra',
      title: 'Fourth Career Should Be Capped',
      requiredSkills: ['Go'],
    },
  ];

  const normalized = normalizeCareerPaths(raw);
  assert.equal(normalized.length, 3);
  assert.equal(normalized[0].id, 'swe');
  assert.equal(normalized[0].title, 'Software Engineer');
  assert.deepEqual(normalized[0].entryRoles, ['Junior SWE']);
  assert.equal(normalized[1].id, 'swe-2');
  assert.deepEqual(normalized[1].entryRoles, []);
  assert.equal(normalized[1].tagline, '');
  assert.equal(normalized[2].id, 'ml');
});

test('normalizeCareerPaths filters malformed, missing-id, missing-title, and non-array inputs', () => {
  assert.deepEqual(normalizeCareerPaths(null), []);
  assert.deepEqual(normalizeCareerPaths({}), []);
  assert.deepEqual(
    normalizeCareerPaths([
      null,
      'not-an-object',
      [],
      { id: '', title: 'Missing ID' },
      { id: 'no-title', title: '   ' },
      { id: 'valid', title: 'Cloud Engineer', requiredSkills: 'invalid' },
    ]),
    [
      {
        id: 'valid',
        title: 'Cloud Engineer',
        tagline: '',
        matchReason: '',
        dayInTheLife: '',
        entryRoles: [],
        requiredSkills: [],
        growthOutlook: '',
        typicalTimeline: '',
      },
    ]
  );
});

test('resolveSelectedCareerId keeps existing match or falls back to first career or null', () => {
  const careers: CareerPath[] = [
    {
      id: 'c1',
      title: 'Frontend Engineer',
      tagline: '',
      matchReason: '',
      dayInTheLife: '',
      entryRoles: [],
      requiredSkills: ['React'],
      growthOutlook: '',
      typicalTimeline: '',
    },
    {
      id: 'c2',
      title: 'Data Engineer',
      tagline: '',
      matchReason: '',
      dayInTheLife: '',
      entryRoles: [],
      requiredSkills: ['SQL'],
      growthOutlook: '',
      typicalTimeline: '',
    },
  ];

  assert.equal(resolveSelectedCareerId(careers, 'c2'), 'c2');
  assert.equal(resolveSelectedCareerId(careers, 'stale-id'), 'c1');
  assert.equal(resolveSelectedCareerId(careers, null), 'c1');
  assert.equal(resolveSelectedCareerId([], 'c1'), null);
});

// ---------------------------------------------------------------------------
// Skill gap analysis
// ---------------------------------------------------------------------------

test('analyzeSkillGap identifies completed vs missing skills via aliases and substrings', () => {
  const studentSkills = ['Python', 'HTML', 'Git & GitHub', 'JS', 'C'];
  const requiredSkills = [
    'Python 3',
    'JavaScript',
    'React',
    'SQL',
    'Git',
    'REST APIs',
    'C++', // should NOT falsely substring-match single-char 'C'
  ];

  const result = analyzeSkillGap(studentSkills, requiredSkills);
  assert.deepEqual(result.completedSkills, ['Python 3', 'JavaScript', 'Git']);
  assert.deepEqual(result.missingSkills, ['React', 'SQL', 'REST APIs', 'C++']);
  assert.equal(result.totalRequired, 7);
  assert.equal(result.readinessPercent, 43);
});

test('analyzeSkillGap deduplicates required skills and handles empty or malformed inputs', () => {
  assert.deepEqual(analyzeSkillGap([], []), {
    completedSkills: [],
    missingSkills: [],
    readinessPercent: 0,
    totalRequired: 0,
  });

  const deduped = analyzeSkillGap(
    ['React.js', null as unknown as string],
    ['React', 'ReactJS', '   ', 123 as unknown as string, 'TypeScript']
  );
  assert.deepEqual(deduped.completedSkills, ['React']);
  assert.deepEqual(deduped.missingSkills, ['TypeScript']);
  assert.equal(deduped.totalRequired, 2);
  assert.equal(deduped.readinessPercent, 50);

  const nonArrays = analyzeSkillGap(
    null as unknown as string[],
    undefined as unknown as string[]
  );
  assert.deepEqual(nonArrays, {
    completedSkills: [],
    missingSkills: [],
    readinessPercent: 0,
    totalRequired: 0,
  });
});

// ---------------------------------------------------------------------------
// Student profile validation
// ---------------------------------------------------------------------------

test('validateStudentProfile accepts a complete valid profile with no errors', () => {
  const valid: Omit<StudentProfile, 'updatedAt'> = {
    name: 'Aarav Sharma',
    educationLevel: 'Undergraduate (Bachelor)',
    degree: 'B.Tech',
    branch: 'Computer Science',
    year: '1st Year',
    interests: ['Web Development'],
    skills: ['Python'],
    careerGoal: 'Become a full-stack software engineer',
  };

  assert.deepEqual(validateStudentProfile(valid), {});
});

test('validateStudentProfile rejects empty, whitespace-only, and missing fields without fallbacks', () => {
  const invalid = validateStudentProfile({
    name: '  ',
    educationLevel: 'Undergraduate (Bachelor)',
    degree: '',
    branch: 'Computer Science',
    year: '   ',
    interests: ['   ', ''],
    skills: [],
    careerGoal: '',
  });

  assert.ok(invalid.name);
  assert.ok(invalid.degree);
  assert.equal(invalid.branch, undefined);
  assert.ok(invalid.year);
  assert.ok(invalid.interests);
  assert.ok(invalid.skills);
  assert.ok(invalid.careerGoal);

  const missingObj = validateStudentProfile(
    null as unknown as Omit<StudentProfile, 'updatedAt'>
  );
  assert.ok(missingObj.name);
  assert.ok(missingObj.degree);
  assert.ok(missingObj.branch);
  assert.ok(missingObj.year);
  assert.ok(missingObj.interests);
  assert.ok(missingObj.skills);
  assert.ok(missingObj.careerGoal);
});

// ---------------------------------------------------------------------------
// Dashboard progress calculations
// ---------------------------------------------------------------------------

test('calculateDashboardProgress combines roadmap, weekly goals, skills, and projects', () => {
  const summary = calculateDashboardProgress({
    roadmap: {
      careerTitle: 'Full-Stack Engineer',
      overview: 'Structured plan',
      estimatedWeeks: 1,
      generatedAt: '2026-12-01',
      weeks: [
        {
          weekNumber: 1,
          title: 'Foundations',
          focusOutcome: 'Learn basics',
          topics: ['HTML', 'CSS'],
          dailyTasks: [
            { id: 't1', dayLabel: 'Day 1', task: 'Build page', durationMinutes: 45 },
            { id: 't2', dayLabel: 'Day 2', task: 'Style grid', durationMinutes: 45 },
          ],
        },
      ],
    },
    completedTaskIds: ['t1', 'stale-removed-task-id'],
    weeklyGoals: [
      { id: 'g1', title: 'Solve 5 problems', targetHours: 3, completed: true, createdAt: '2026-12-01' },
      { id: 'g2', title: 'Ship mini project', targetHours: 4, completed: false, createdAt: '2026-12-01' },
    ],
    projects: [
      {
        id: 'p1',
        title: 'CLI Tracker',
        level: 'Beginner',
        summary: 'Task CLI',
        skillsApplied: ['Python'],
        deliverables: ['Repo'],
        estimatedHours: 6,
        whyItMatters: 'Shows fundamentals',
      },
      {
        id: 'p2',
        title: 'REST Service',
        level: 'Intermediate',
        summary: 'API',
        skillsApplied: ['Node.js'],
        deliverables: ['Tests'],
        estimatedHours: 10,
        whyItMatters: 'Shows backend skill',
      },
    ],
    projectStatuses: { p1: 'completed', p2: 'in_progress' },
    readinessPercent: 50,
  });

  assert.equal(summary.completedRoadmapTasks, 1);
  assert.equal(summary.totalRoadmapTasks, 2);
  assert.equal(summary.roadmapPercent, 50);
  assert.equal(summary.completedWeeklyGoals, 1);
  assert.equal(summary.totalWeeklyGoals, 2);
  assert.equal(summary.weeklyGoalsPercent, 50);
  assert.equal(summary.projectsInProgressOrDone, 2);
  assert.equal(summary.totalProjects, 2);
  // 50*0.4 (20) + 50*0.35 (17.5) + 50*0.15 (7.5) + 50*0.1 (5) = 50
  assert.equal(summary.overallProgressPercent, 50);
});

test('calculateDashboardProgress handles empty data, malformed weeks, and clamped readiness', () => {
  const emptySummary = calculateDashboardProgress({
    roadmap: null,
    completedTaskIds: [],
    weeklyGoals: [],
    projects: [],
    projectStatuses: {},
    readinessPercent: 0,
  });
  assert.deepEqual(emptySummary, {
    totalRoadmapTasks: 0,
    completedRoadmapTasks: 0,
    roadmapPercent: 0,
    completedWeeklyGoals: 0,
    totalWeeklyGoals: 0,
    weeklyGoalsPercent: 0,
    projectsInProgressOrDone: 0,
    totalProjects: 0,
    overallProgressPercent: 0,
  });

  const malformedSummary = calculateDashboardProgress({
    roadmap: {
      careerTitle: 'Broken',
      overview: '',
      estimatedWeeks: 1,
      generatedAt: '',
      weeks: [
        { weekNumber: 1, title: 'W1', focusOutcome: '', topics: [], dailyTasks: undefined as unknown as [] },
      ],
    },
    completedTaskIds: null as unknown as string[],
    weeklyGoals: null as unknown as [],
    projects: null as unknown as [],
    projectStatuses: [] as unknown as Record<string, ProjectStatus>,
    readinessPercent: Number.NaN,
  });
  assert.equal(malformedSummary.overallProgressPercent, 0);

  const clampedHigh = calculateDashboardProgress({
    roadmap: null,
    completedTaskIds: [],
    weeklyGoals: [],
    projects: [],
    projectStatuses: {},
    readinessPercent: 250,
  });
  assert.equal(clampedHigh.overallProgressPercent, 40);
});

// ---------------------------------------------------------------------------
// Roadmap normalization, staleness, and Markdown formatting
// ---------------------------------------------------------------------------

test('normalizeLearningRoadmap validates weeks, fills missing task defaults, and deduplicates task IDs', () => {
  const roadmap = normalizeLearningRoadmap(
    {
      careerTitle: '',
      overview: '  12-week plan  ',
      estimatedWeeks: 99,
      weeks: [
        {
          weekNumber: -2,
          title: '  ',
          focusOutcome: 'Learn basics',
          topics: ['HTML', '', null],
          dailyTasks: [
            { id: 't1', dayLabel: 'Day 1', task: 'Build header', durationMinutes: 45 },
            { id: 't1', dayLabel: '', task: 'Build footer', durationMinutes: -10 },
            { id: 'empty-task', dayLabel: 'Day 3', task: '   ', durationMinutes: 30 },
            null,
          ],
        },
        null,
      ],
    },
    'Frontend Developer'
  );

  assert.ok(roadmap);
  assert.equal(roadmap.careerTitle, 'Frontend Developer');
  assert.equal(roadmap.overview, '12-week plan');
  assert.equal(roadmap.estimatedWeeks, 1);
  assert.equal(roadmap.weeks[0].weekNumber, 1);
  assert.equal(roadmap.weeks[0].title, 'Week 1');
  assert.deepEqual(roadmap.weeks[0].topics, ['HTML']);
  assert.equal(roadmap.weeks[0].dailyTasks.length, 2);
  assert.equal(roadmap.weeks[0].dailyTasks[0].id, 't1');
  assert.equal(roadmap.weeks[0].dailyTasks[1].id, 't1-2');
  assert.equal(roadmap.weeks[0].dailyTasks[1].dayLabel, 'Day 2');
  assert.equal(roadmap.weeks[0].dailyTasks[1].durationMinutes, 30);
});

test('normalizeLearningRoadmap rejects non-objects and empty weeks', () => {
  assert.equal(normalizeLearningRoadmap(null), null);
  assert.equal(normalizeLearningRoadmap([]), null);
  assert.equal(normalizeLearningRoadmap({ careerTitle: 'SWE', weeks: [] }), null);
  assert.equal(normalizeLearningRoadmap({ careerTitle: 'SWE', weeks: [null] }), null);
});

test('isCareerPlanStale detects mismatched target careers case-insensitively and ignores blanks', () => {
  assert.equal(isCareerPlanStale('Full-Stack Developer', 'full-stack developer'), false);
  assert.equal(isCareerPlanStale('Full-Stack Developer', 'Cloud Engineer'), true);
  assert.equal(isCareerPlanStale(null, 'Cloud Engineer'), false);
  assert.equal(isCareerPlanStale('Cloud Engineer', ''), false);
  assert.equal(isCareerPlanStale(undefined, undefined), false);
});

test('formatRoadmapMarkdown exports structured checklist and handles missing optional fields', () => {
  const md = formatRoadmapMarkdown(
    {
      careerTitle: 'Backend Engineer',
      overview: 'Build API mastery.',
      estimatedWeeks: 1,
      generatedAt: '2026-12-01',
      weeks: [
        {
          weekNumber: 1,
          title: 'HTTP & Node',
          focusOutcome: 'Ship an Express REST service',
          topics: ['REST', 'Express'],
          dailyTasks: [
            { id: 'w1-1', dayLabel: 'Day 1', task: 'Create health endpoint', durationMinutes: 45 },
            { id: 'w1-2', dayLabel: 'Day 2', task: 'Add input validation', durationMinutes: 60 },
          ],
        },
      ],
    },
    ['w1-1']
  );

  assert.match(md, /# PathPilot AI — Backend Engineer Roadmap/);
  assert.match(md, /1 \/ 2 daily tasks completed/);
  assert.match(md, /- \*\*Weekly Goal:\*\* Ship an Express REST service/);
  assert.match(md, /- \[x\] \*\*Day 1\*\* \(45m\): Create health endpoint/);
  assert.match(md, /- \[ \] \*\*Day 2\*\* \(60m\): Add input validation/);

  const minimalMd = formatRoadmapMarkdown(
    {
      careerTitle: '',
      overview: '',
      estimatedWeeks: Number.NaN,
      generatedAt: '',
      weeks: [],
    } as LearningRoadmap,
    null as unknown as string[]
  );
  assert.match(minimalMd, /# PathPilot AI — Target Career Roadmap/);
  assert.match(minimalMd, /\*\*Duration:\*\* 0 Weeks/);
  assert.match(minimalMd, /0 \/ 0 daily tasks completed/);
});

// ---------------------------------------------------------------------------
// Project normalization & Markdown formatting
// ---------------------------------------------------------------------------

test('normalizeCareerProjects enforces valid difficulty, unique IDs, and non-negative hours', () => {
  const normalized = normalizeCareerProjects([
    null,
    { id: 'no-title', title: '   ' },
    {
      id: 'p1',
      title: 'CLI Habit Tracker',
      level: 'Intermediate',
      summary: 'Terminal app',
      skillsApplied: ['Python', ''],
      deliverables: ['Tests'],
      estimatedHours: 8,
      whyItMatters: 'Clean CLI UX',
    },
    {
      id: 'p1',
      title: 'Invalid Level Project',
      level: 'Expert',
      estimatedHours: -5,
      skillsApplied: 'not-array',
      deliverables: null,
    },
  ]);

  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].id, 'p1');
  assert.equal(normalized[0].level, 'Intermediate');
  assert.equal(normalized[1].id, 'p1-2');
  assert.equal(normalized[1].level, 'Beginner');
  assert.equal(normalized[1].estimatedHours, 0);
  assert.deepEqual(normalized[1].skillsApplied, []);
  assert.deepEqual(normalized[1].deliverables, []);
  assert.deepEqual(normalizeCareerProjects('invalid'), []);
});

test('formatProjectsMarkdown exports project blueprints and recovers gracefully from unknown statuses or empty list', () => {
  const projects: CareerProject[] = [
    {
      id: 'proj-1',
      title: 'API Rate Limiter',
      level: 'Intermediate',
      summary: 'Token bucket middleware for Express.',
      skillsApplied: ['Node.js', 'Redis'],
      deliverables: ['Benchmark script', 'Unit tests'],
      estimatedHours: 10,
      whyItMatters: 'Demonstrates backend reliability concepts.',
    },
    {
      id: 'proj-2',
      title: 'Portfolio Static Site',
      level: 'Beginner',
      summary: 'Clean landing page.',
      skillsApplied: [],
      deliverables: [],
      estimatedHours: 4,
      whyItMatters: 'Shows HTML/CSS.',
    },
  ];

  const md = formatProjectsMarkdown(
    projects,
    {
      'proj-1': 'in_progress',
      'proj-2': 'unknown_status' as ProjectStatus,
    },
    'Backend Engineer'
  );

  assert.match(md, /# PathPilot AI — Backend Engineer Portfolio Projects/);
  assert.match(md, /Total Projects: 2/);
  assert.match(md, /## API Rate Limiter \(Intermediate\)/);
  assert.match(md, /\*\*Status:\*\* In Progress/);
  assert.match(md, /\*\*Status:\*\* Not Started/);
  assert.doesNotMatch(md, /undefined/);
  assert.match(md, /  - Benchmark script/);

  const emptyMd = formatProjectsMarkdown([], {}, '');
  assert.match(emptyMd, /# PathPilot AI — Target Career Portfolio Projects/);
  assert.match(emptyMd, /Total Projects: 0/);
});

// ---------------------------------------------------------------------------
// Opportunity filtering
// ---------------------------------------------------------------------------

test('filterOpportunities filters by category, verification, query across fields, and malformed items', () => {
  const items: Opportunity[] = [
    {
      id: '1',
      title: 'Google Summer of Code',
      organization: 'Google Open Source',
      category: 'Internship',
      verification: 'verified',
      verificationNote: 'Official global open-source program',
      deadlineLabel: 'Annual (March-April)',
      eligibility: 'University students 18+',
      description: 'Contribute to open-source organizations.',
      tags: ['Open Source', 'Remote'],
    },
    {
      id: '2',
      title: 'Campus Builders Hackathon',
      organization: 'Sample University Club',
      category: 'Hackathon',
      verification: 'sample',
      verificationNote: 'Sample entry for tracking',
      deadlineLabel: 'Sample Timeline',
      eligibility: 'First-year students',
      description: '24-hour beginner prototype sprint.',
      tags: ['Beginner', 'Campus'],
    },
    {
      id: '3',
      title: 'Cloud Cert Voucher',
      organization: 'Cloud Academy',
      category: 'Certification',
      verification: 'verified',
      verificationNote: 'Official voucher',
      deadlineLabel: 'Rolling',
      eligibility: 'Enrolled undergraduates',
      description: 'Foundational certification.',
      tags: undefined as unknown as string[],
    },
  ];

  assert.equal(
    filterOpportunities(items, { category: 'All', verification: 'verified', query: '' }).length,
    2
  );
  assert.equal(
    filterOpportunities(items, { category: 'Hackathon', verification: 'all', query: '  BEGINNER  ' }).length,
    1
  );
  assert.equal(
    filterOpportunities(items, { category: 'All', verification: 'all', query: 'enrolled undergraduates' }).length,
    1
  );
  assert.equal(
    filterOpportunities(items, { category: 'Scholarship', verification: 'all', query: '' }).length,
    0
  );
  assert.deepEqual(
    filterOpportunities(null as unknown as Opportunity[], {
      category: 'All',
      verification: 'all',
      query: 'test',
    }),
    []
  );
});

// ---------------------------------------------------------------------------
// Type guards, unique IDs, merging & extended profile validation
// ---------------------------------------------------------------------------

test('type guards validate known enum values and reject invalid or non-string inputs', () => {
  assert.equal(isEducationLevel('Undergraduate (Bachelor)'), true);
  assert.equal(isEducationLevel('Unknown'), false);
  assert.equal(isEducationLevel(null), false);

  assert.equal(isProjectStatus('in_progress'), true);
  assert.equal(isProjectStatus('archived'), false);

  assert.equal(isOpportunityCategory('Scholarship'), true);
  assert.equal(isOpportunityCategory('Contest'), false);

  assert.equal(isOpportunityTrackingStatus('applied'), true);
  assert.equal(isOpportunityTrackingStatus('pending'), false);
});

test('createUniqueId generates distinct prefixed IDs across rapid consecutive calls', () => {
  const ids = new Set(Array.from({ length: 50 }, () => createUniqueId('goal')));
  assert.equal(ids.size, 50);
  for (const id of ids) {
    assert.ok(id.startsWith('goal-'));
  }
});

test('mergeUniqueListItems deduplicates pending comma-separated entries by alias and case', () => {
  const merged = mergeUniqueListItems(['Python', 'Git'], 'python 3, TypeScript, git & github, React');
  assert.deepEqual(merged, ['Python', 'Git', 'TypeScript', 'React']);
  assert.deepEqual(mergeUniqueListItems(['SQL'], '   '), ['SQL']);
});

test('validateStudentProfile enforces server-aligned max lengths and list caps', () => {
  const oversized = validateStudentProfile({
    name: 'A'.repeat(101),
    educationLevel: 'Undergraduate (Bachelor)',
    degree: 'B'.repeat(81),
    branch: 'C'.repeat(121),
    year: 'Y'.repeat(61),
    interests: Array.from({ length: 26 }, (_, i) => `Interest ${i}`),
    skills: Array.from({ length: 41 }, (_, i) => `Skill ${i}`),
    careerGoal: 'G'.repeat(401),
  });

  assert.match(oversized.name ?? '', /at most 100/);
  assert.match(oversized.degree ?? '', /at most 80/);
  assert.match(oversized.branch ?? '', /at most 120/);
  assert.match(oversized.year ?? '', /at most 60/);
  assert.match(oversized.interests ?? '', /25/);
  assert.match(oversized.skills ?? '', /40/);
  assert.match(oversized.careerGoal ?? '', /at most 400/);

  const badSemester = validateStudentProfile({
    name: 'Aarav',
    educationLevel: 'Undergraduate (Bachelor)',
    degree: 'B.Tech',
    branch: 'CSE',
    year: '1st Year',
    semester: 'S'.repeat(41),
    interests: ['AI'],
    skills: ['Python'],
    careerGoal: 'Build software',
  });
  assert.match(badSemester.semester ?? '', /at most 40/);
});

// ---------------------------------------------------------------------------
// 1. Semester-aware career planning
// ---------------------------------------------------------------------------

test('semester helpers infer defaults, parse semester numbers, and build academic phases', () => {
  assert.equal(inferDefaultSemesterForYear('1st Year'), 'Semester 1');
  assert.equal(inferDefaultSemesterForYear('2nd Year'), 'Semester 3');
  assert.equal(inferDefaultSemesterForYear('3rd Year'), 'Semester 5');
  assert.equal(inferDefaultSemesterForYear('4th Year / Final'), 'Semester 7');

  assert.equal(parseSemesterNumber('Semester 4', '2nd Year'), 4);
  assert.equal(parseSemesterNumber(undefined, '3rd Year'), 5);

  const sem1 = getAcademicTimelineContext('1st Year', 'Semester 2', 'Undergraduate (Bachelor)');
  assert.equal(sem1.semesterNumber, 2);
  assert.equal(sem1.recommendedWeeklyHours, 6);
  assert.match(sem1.phaseTitle, /Foundational/i);

  const sem6 = getAcademicTimelineContext('3rd Year', 'Semester 6', 'Undergraduate (Bachelor)');
  assert.equal(sem6.semesterNumber, 6);
  assert.equal(sem6.recommendedWeeklyHours, 10);
  assert.match(sem6.phaseTitle, /Internship Execution/i);

  const hs = getAcademicTimelineContext('Incoming', undefined, 'High School / Pre-University');
  assert.equal(hs.recommendedWeeklyHours, 5);
  assert.match(hs.phaseTitle, /Pre-University/i);
});

test('generateSemesterWeeklyGoals scales goals and hour budgets by semester stage', () => {
  const baseProfile: StudentProfile = {
    name: 'Riya',
    educationLevel: 'Undergraduate (Bachelor)',
    degree: 'B.Tech',
    branch: 'CSE',
    year: '1st Year',
    semester: 'Semester 1',
    interests: ['Web'],
    skills: ['Python'],
    careerGoal: 'SWE',
    updatedAt: '2026-12-01',
  };

  const earlyGoals = generateSemesterWeeklyGoals({
    profile: baseProfile,
    activeCareer: null,
    skillGap: null,
  });
  assert.equal(earlyGoals.length, 3);
  assert.equal(earlyGoals[0].semesterContext, '1st Year · Semester 1');
  assert.equal(
    earlyGoals.reduce((sum, g) => sum + g.targetHours, 0),
    6
  );

  const juniorGoals = generateSemesterWeeklyGoals({
    profile: { ...baseProfile, year: '3rd Year', semester: 'Semester 5' },
    activeCareer: {
      id: 'backend',
      title: 'Backend Engineer',
      tagline: '',
      matchReason: '',
      dayInTheLife: '',
      entryRoles: [],
      requiredSkills: ['Docker', 'SQL'],
      growthOutlook: '',
      typicalTimeline: '',
    },
    skillGap: {
      completedSkills: [],
      missingSkills: ['Docker', 'SQL'],
      readinessPercent: 0,
      totalRequired: 2,
    },
  });
  assert.equal(juniorGoals.length, 3);
  assert.equal(
    juniorGoals.reduce((sum, g) => sum + g.targetHours, 0),
    10
  );
  assert.match(juniorGoals[0].title, /Docker/);
});

// ---------------------------------------------------------------------------
// 2. Career readiness evidence (studied vs demonstrated + guidance)
// ---------------------------------------------------------------------------

test('analyzeCareerReadinessEvidence distinguishes project-demonstrated vs studied skills and builds guidance', () => {
  const evidence = analyzeCareerReadinessEvidence({
    studentSkills: ['Python', 'SQL'],
    requiredSkills: ['Python', 'SQL', 'Docker', 'Testing'],
    projects: [
      {
        id: 'p1',
        title: 'REST Inventory API',
        level: 'Intermediate',
        summary: 'API with Postgres',
        skillsApplied: ['Python 3'],
        deliverables: ['Docs'],
        estimatedHours: 8,
        whyItMatters: 'Shows backend craft',
      },
      {
        id: 'p2',
        title: 'Container Lab',
        level: 'Intermediate',
        summary: 'Dockerize app',
        skillsApplied: ['Docker'],
        deliverables: ['Dockerfile'],
        estimatedHours: 4,
        whyItMatters: 'Ops readiness',
      },
    ],
    projectStatuses: {
      p1: 'completed',
      p2: 'in_progress', // NOT completed -> should NOT count as demonstrated yet
    },
    roadmap: {
      careerTitle: 'Backend Engineer',
      overview: 'Plan',
      estimatedWeeks: 1,
      generatedAt: '2026-12-01',
      weeks: [
        {
          weekNumber: 2,
          title: 'Automated Testing with Pytest',
          focusOutcome: 'Write integration tests',
          topics: ['Testing', 'Pytest'],
          dailyTasks: [],
        },
      ],
    },
  });

  assert.deepEqual(evidence.demonstratedSkills, ['Python']);
  assert.deepEqual(evidence.studiedSkills, ['SQL']);
  assert.deepEqual(evidence.missingSkills, ['Docker', 'Testing']);
  assert.equal(evidence.demonstratedCount, 1);
  assert.equal(evidence.studiedCount, 1);
  assert.equal(evidence.missingCount, 2);
  // (1 * 1.0 + 1 * 0.65) / 4 = 0.4125 -> 41%
  assert.equal(evidence.transparentScorePercent, 41);
  assert.equal(evidence.evidenceVerifiedPercent, 25);
  assert.equal(evidence.skillCoveragePercent, 50);
  assert.equal(evidence.skillEvidence[0].projectTitles[0], 'REST Inventory API');

  const dockerGuide = evidence.missingSkillGuidance.find((g) => g.skill === 'Docker');
  assert.match(dockerGuide?.sourceHint ?? '', /Project · Container Lab/);

  const testGuide = evidence.missingSkillGuidance.find((g) => g.skill === 'Testing');
  assert.match(testGuide?.sourceHint ?? '', /Roadmap · Week 2/);
});

// ---------------------------------------------------------------------------
// 3. Project-to-portfolio description & Markdown evidence export
// ---------------------------------------------------------------------------

test('generatePortfolioProjectDescription links skills, deliverables, and evidence notes', () => {
  const project: CareerProject = {
    id: 'p1',
    title: 'Telemetry Dashboard',
    level: 'Intermediate',
    summary: 'Visualize system latency metrics in real time',
    skillsApplied: ['TypeScript', 'React', 'SQL'],
    deliverables: ['Interactive charts', 'Unit tests'],
    estimatedHours: 10,
    whyItMatters: 'Demonstrates frontend state and API integration',
  };

  const portfolio = generatePortfolioProjectDescription({
    project,
    status: 'completed',
    evidence: {
      repoUrl: 'https://github.com/student/telemetry',
      demoUrl: 'https://telemetry.example.com',
      notes: 'Reduced chart re-render latency by 35%.',
      updatedAt: '2026-12-01',
    },
    careerTitle: 'Frontend Engineer',
    requiredCareerSkills: ['React', 'TypeScript', 'CSS'],
  });

  assert.deepEqual(portfolio.matchedCareerSkills, ['TypeScript', 'React']);
  assert.match(portfolio.summaryParagraph, /Built Telemetry Dashboard/);
  assert.match(portfolio.summaryParagraph, /Reduced chart re-render latency/);
  assert.equal(portfolio.resumeBullets.length, 3);
  assert.match(portfolio.markdownBlock, /Repository: https:\/\/github\.com\/student\/telemetry/);

  const mdWithEvidence = formatProjectsMarkdown(
    [project],
    { p1: 'completed' },
    'Frontend Engineer',
    {
      p1: {
        repoUrl: 'https://github.com/student/telemetry',
        notes: 'Shipped with Playwright tests',
        updatedAt: '2026-12-01',
      },
    }
  );
  assert.match(mdWithEvidence, /Repository Evidence.*github\.com\/student\/telemetry/);
  assert.match(mdWithEvidence, /Build Reflection.*Playwright tests/);
});

// ---------------------------------------------------------------------------
// 4. Smart internship & opportunity matching
// ---------------------------------------------------------------------------

test('evaluateOpportunityMatch assesses skill fit, demonstrated skills, and academic eligibility', () => {
  const profile: StudentProfile = {
    name: 'Kabir',
    educationLevel: 'Undergraduate (Bachelor)',
    degree: 'B.Tech',
    branch: 'Computer Science',
    year: '2nd Year',
    semester: 'Semester 3',
    interests: ['Open Source'],
    skills: ['Git', 'Python'],
    careerGoal: 'Backend',
    updatedAt: '2026-12-01',
  };

  const opp: Opportunity = {
    id: 'opp-1',
    title: 'Sophomore Systems Internship',
    organization: 'Example Org',
    category: 'Internship',
    verification: 'verified',
    verificationNote: 'Official program',
    deadlineLabel: 'Annual',
    eligibility: '1st and 2nd year CS undergraduates',
    description: 'Build Python and SQL microservices',
    tags: ['Python', 'SQL'],
    requiredSkills: ['Python', 'Git', 'Docker'],
    eligibleYears: ['1st Year', '2nd Year'],
    eligibleLevels: ['Undergraduate (Bachelor)'],
    preferredBranches: ['Computer Science'],
  };

  const fit = evaluateOpportunityMatch(opp, profile, ['Python']);
  assert.equal(fit.status, 'eligible');
  assert.equal(fit.academicEligible, true);
  assert.deepEqual(fit.matchedSkills, ['Python', 'Git']);
  assert.deepEqual(fit.demonstratedMatchedSkills, ['Python']);
  assert.deepEqual(fit.missingSkills, ['Docker']);

  // Year mismatch yields partial/check_requirements with clear missing requirement
  const seniorOpp: Opportunity = {
    ...opp,
    eligibleYears: ['3rd Year', '4th Year / Final'],
    requiredSkills: ['Docker', 'Kubernetes'],
  };
  const mismatch = evaluateOpportunityMatch(seniorOpp, profile, []);
  assert.equal(mismatch.status, 'check_requirements');
  assert.equal(mismatch.academicEligible, false);
  assert.ok(mismatch.missingRequirements.some((r) => /Academic year/.test(r)));

  const nullProfileMatch = evaluateOpportunityMatch(opp, null);
  assert.equal(nullProfileMatch.status, 'check_requirements');
});

// ---------------------------------------------------------------------------
// 5. Personalized next-action recommendation engine
// ---------------------------------------------------------------------------

test('computePersonalizedNextAction prioritizes highest-impact action accurately', () => {
  const profile: StudentProfile = {
    name: 'Diya',
    educationLevel: 'Undergraduate (Bachelor)',
    degree: 'B.Tech',
    branch: 'CSE',
    year: '2nd Year',
    semester: 'Semester 4',
    interests: ['AI'],
    skills: ['Python'],
    careerGoal: 'ML Engineer',
    updatedAt: '2026-12-01',
  };

  const noCareerAction = computePersonalizedNextAction({
    profile,
    activeCareer: null,
    readinessEvidence: null,
    roadmap: null,
    completedTaskIds: [],
    projects: [],
    projectStatuses: {},
    projectEvidence: {},
    weeklyGoals: [],
    opportunities: [],
    opportunityStatuses: {},
  });
  assert.equal(noCareerAction.targetView, 'careers');

  const career: CareerPath = {
    id: 'ml',
    title: 'ML Engineer',
    tagline: '',
    matchReason: '',
    dayInTheLife: '',
    entryRoles: [],
    requiredSkills: ['Python', 'SQL'],
    growthOutlook: '',
    typicalTimeline: '',
  };

  const evidenceGapAction = computePersonalizedNextAction({
    profile,
    activeCareer: career,
    readinessEvidence: null,
    roadmap: null,
    completedTaskIds: [],
    projects: [
      {
        id: 'proj-1',
        title: 'Classifier CLI',
        level: 'Beginner',
        summary: 'CLI',
        skillsApplied: ['Python'],
        deliverables: ['Repo'],
        estimatedHours: 5,
        whyItMatters: 'Foundations',
      },
    ],
    projectStatuses: { 'proj-1': 'completed' },
    projectEvidence: {},
    weeklyGoals: [],
    opportunities: [],
    opportunityStatuses: {},
  });
  assert.equal(evidenceGapAction.targetView, 'projects');
  assert.match(evidenceGapAction.title, /Attach GitHub or reflection evidence/);

  const roadmapAction = computePersonalizedNextAction({
    profile,
    activeCareer: career,
    readinessEvidence: null,
    roadmap: null,
    completedTaskIds: [],
    projects: [],
    projectStatuses: {},
    projectEvidence: {},
    weeklyGoals: [],
    opportunities: [],
    opportunityStatuses: {},
  });
  assert.equal(roadmapAction.targetView, 'roadmap');
  assert.match(roadmapAction.title, /12-week ML Engineer roadmap/);

  const taskAction = computePersonalizedNextAction({
    profile,
    activeCareer: career,
    readinessEvidence: null,
    roadmap: {
      careerTitle: 'ML Engineer',
      overview: 'Plan',
      estimatedWeeks: 1,
      generatedAt: '2026-12-01',
      weeks: [
        {
          weekNumber: 1,
          title: 'Data Prep',
          focusOutcome: 'SQL practice',
          topics: ['SQL'],
          dailyTasks: [
            { id: 't1', dayLabel: 'Day 1', task: 'Practice JOINs', durationMinutes: 45 },
          ],
        },
      ],
    },
    completedTaskIds: [],
    projects: [],
    projectStatuses: {},
    projectEvidence: {},
    weeklyGoals: [],
    opportunities: [],
    opportunityStatuses: {},
  });
  assert.equal(taskAction.targetView, 'roadmap');
  assert.match(taskAction.title, /Practice JOINs/);
});


