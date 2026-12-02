import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSkillGap,
  calculateDashboardProgress,
  filterOpportunities,
  formatProjectsMarkdown,
  formatRoadmapMarkdown,
  isCareerPlanStale,
  normalizeSkill,
  parseCommaSeparatedList,
  validateStudentProfile,
} from './careerLogic';
import { sanitizePersistedState } from './storage';
import type { Opportunity } from '../types';

test('normalizeSkill normalizes casing and common aliases', () => {
  assert.equal(normalizeSkill('  React.js '), 'react');
  assert.equal(normalizeSkill('JS'), 'javascript');
  assert.equal(normalizeSkill('Python 3'), 'python');
  assert.equal(normalizeSkill('DSA'), 'data structures and algorithms');
});

test('parseCommaSeparatedList deduplicates equivalent skills cleanly', () => {
  const result = parseCommaSeparatedList('Python, python 3, React.js, , SQL');
  assert.deepEqual(result, ['Python', 'React.js', 'SQL']);
});

test('analyzeSkillGap identifies completed vs missing skills and calculates readiness', () => {
  const studentSkills = ['Python', 'HTML', 'Git & GitHub', 'JS'];
  const requiredSkills = [
    'Python 3',
    'JavaScript',
    'React',
    'SQL',
    'Git',
    'REST APIs',
  ];

  const result = analyzeSkillGap(studentSkills, requiredSkills);
  assert.deepEqual(result.completedSkills, ['Python 3', 'JavaScript', 'Git']);
  assert.deepEqual(result.missingSkills, ['React', 'SQL', 'REST APIs']);
  assert.equal(result.totalRequired, 6);
  assert.equal(result.readinessPercent, 50);
});

test('calculateDashboardProgress combines roadmap, weekly goals, skills, and projects', () => {
  const summary = calculateDashboardProgress({
    roadmap: {
      careerTitle: 'Full-Stack Engineer',
      overview: 'Structured plan',
      estimatedWeeks: 4,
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
    completedTaskIds: ['t1'],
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
    ],
    projectStatuses: { p1: 'completed' },
    readinessPercent: 50,
  });

  assert.equal(summary.completedRoadmapTasks, 1);
  assert.equal(summary.totalRoadmapTasks, 2);
  assert.equal(summary.roadmapPercent, 50);
  assert.equal(summary.completedWeeklyGoals, 1);
  assert.equal(summary.weeklyGoalsPercent, 50);
  assert.equal(summary.projectsInProgressOrDone, 1);
  // 50*0.4 (20) + 50*0.35 (17.5) + 50*0.15 (7.5) + 100*0.1 (10) = 55
  assert.equal(summary.overallProgressPercent, 55);
});

test('filterOpportunities filters by category, verification status, and search query', () => {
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
  ];

  assert.equal(
    filterOpportunities(items, { category: 'All', verification: 'verified', query: '' }).length,
    1
  );
  assert.equal(
    filterOpportunities(items, { category: 'Hackathon', verification: 'all', query: 'beginner' }).length,
    1
  );
  assert.equal(
    filterOpportunities(items, { category: 'Scholarship', verification: 'all', query: '' }).length,
    0
  );
});

test('validateStudentProfile enforces required fields without silent fallbacks', () => {
  const invalid = validateStudentProfile({
    name: '  ',
    educationLevel: 'Undergraduate (Bachelor)',
    degree: '',
    branch: 'Computer Science',
    year: '1st Year',
    interests: [],
    skills: [],
    careerGoal: '',
  });

  assert.ok(invalid.name);
  assert.ok(invalid.degree);
  assert.ok(invalid.interests);
  assert.ok(invalid.skills);
  assert.ok(invalid.careerGoal);
  assert.equal(invalid.branch, undefined);
});

test('isCareerPlanStale detects mismatched target careers case-insensitively', () => {
  assert.equal(isCareerPlanStale('Full-Stack Developer', 'full-stack developer'), false);
  assert.equal(isCareerPlanStale('Full-Stack Developer', 'Cloud Engineer'), true);
  assert.equal(isCareerPlanStale(null, 'Cloud Engineer'), false);
  assert.equal(isCareerPlanStale('Cloud Engineer', ''), false);
});

test('formatRoadmapMarkdown exports structured checklist with completion progress', () => {
  const md = formatRoadmapMarkdown(
    {
      careerTitle: 'Backend Engineer',
      overview: 'Build API mastery.',
      estimatedWeeks: 4,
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
  assert.match(md, /- \[x\] \*\*Day 1\*\* \(45m\): Create health endpoint/);
  assert.match(md, /- \[ \] \*\*Day 2\*\* \(60m\): Add input validation/);
});

test('formatProjectsMarkdown exports project blueprints and build statuses', () => {
  const md = formatProjectsMarkdown(
    [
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
    ],
    { 'proj-1': 'in_progress' },
    'Backend Engineer'
  );

  assert.match(md, /# PathPilot AI — Backend Engineer Portfolio Projects/);
  assert.match(md, /## API Rate Limiter \(Intermediate\)/);
  assert.match(md, /\*\*Status:\*\* In Progress/);
  assert.match(md, /  - Benchmark script/);
});

test('sanitizePersistedState drops malformed chatMessages missing string content', () => {
  const raw = JSON.stringify({
    profile: { name: 'Aarav', skills: ['Python', 42], interests: null },
    chatMessages: [
      { id: 'm1', role: 'user', content: 'Hi', timestamp: '2026-12-01' },
      { id: 'm2', role: 'assistant', timestamp: '2026-12-01' },
      { id: 'm3', role: 'assistant', content: null, timestamp: '2026-12-01' },
      null,
    ],
  });

  const clean = sanitizePersistedState(raw, false);
  assert.equal(clean.chatMessages.length, 1);
  assert.equal(clean.chatMessages[0].id, 'm1');
  assert.deepEqual(clean.profile?.skills, ['Python']);
  assert.deepEqual(clean.profile?.interests, []);
});
