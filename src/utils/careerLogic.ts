import type {
  CareerProject,
  LearningRoadmap,
  Opportunity,
  OpportunityCategory,
  OpportunityVerification,
  ProjectStatus,
  SkillGapResult,
  StudentProfile,
  WeeklyGoal,
} from '../types';

const SKILL_ALIASES: Record<string, string> = {
  js: 'javascript',
  'javascript es6': 'javascript',
  ts: 'typescript',
  py: 'python',
  'python 3': 'python',
  'c++': 'cpp',
  'react.js': 'react',
  reactjs: 'react',
  'node.js': 'nodejs',
  node: 'nodejs',
  'next.js': 'nextjs',
  html5: 'html',
  css3: 'css',
  'tailwind css': 'tailwind',
  tailwindcss: 'tailwind',
  postgres: 'postgresql',
  sql: 'sql',
  ml: 'machine learning',
  ai: 'artificial intelligence',
  dsa: 'data structures and algorithms',
  'data structures & algorithms': 'data structures and algorithms',
  'git & github': 'git',
  github: 'git',
};

export function normalizeSkill(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return SKILL_ALIASES[cleaned] ?? cleaned;
}

export function parseCommaSeparatedList(input: string): string[] {
  const seen = new Set<string>();
  const items: string[] = [];

  for (const part of input.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = normalizeSkill(trimmed);
    if (!seen.has(key)) {
      seen.add(key);
      items.push(trimmed);
    }
  }

  return items;
}

export function analyzeSkillGap(
  studentSkills: string[],
  requiredSkills: string[]
): SkillGapResult {
  const normalizedStudentSet = new Set(
    studentSkills.map(normalizeSkill).filter(Boolean)
  );

  const completedSkills: string[] = [];
  const missingSkills: string[] = [];
  const seenRequired = new Set<string>();

  for (const req of requiredSkills) {
    const trimmed = req.trim();
    if (!trimmed) continue;
    const normReq = normalizeSkill(trimmed);
    if (seenRequired.has(normReq)) continue;
    seenRequired.add(normReq);

    const isMatched =
      normalizedStudentSet.has(normReq) ||
      Array.from(normalizedStudentSet).some(
        (owned) =>
          owned.length >= 3 &&
          normReq.length >= 3 &&
          (owned.includes(normReq) || normReq.includes(owned))
      );

    if (isMatched) {
      completedSkills.push(trimmed);
    } else {
      missingSkills.push(trimmed);
    }
  }

  const totalRequired = completedSkills.length + missingSkills.length;
  const readinessPercent =
    totalRequired === 0
      ? 0
      : Math.round((completedSkills.length / totalRequired) * 100);

  return {
    completedSkills,
    missingSkills,
    readinessPercent,
    totalRequired,
  };
}

export interface DashboardProgressSummary {
  totalRoadmapTasks: number;
  completedRoadmapTasks: number;
  roadmapPercent: number;
  completedWeeklyGoals: number;
  totalWeeklyGoals: number;
  weeklyGoalsPercent: number;
  projectsInProgressOrDone: number;
  totalProjects: number;
  overallProgressPercent: number;
}

export function calculateDashboardProgress(params: {
  roadmap: LearningRoadmap | null;
  completedTaskIds: string[];
  weeklyGoals: WeeklyGoal[];
  projects: CareerProject[];
  projectStatuses: Record<string, ProjectStatus>;
  readinessPercent: number;
}): DashboardProgressSummary {
  const {
    roadmap,
    completedTaskIds,
    weeklyGoals,
    projects,
    projectStatuses,
    readinessPercent,
  } = params;

  const allTaskIds = roadmap
    ? roadmap.weeks.flatMap((week) => week.dailyTasks.map((t) => t.id))
    : [];
  const completedSet = new Set(completedTaskIds);
  const completedRoadmapTasks = allTaskIds.filter((id) =>
    completedSet.has(id)
  ).length;
  const totalRoadmapTasks = allTaskIds.length;
  const roadmapPercent =
    totalRoadmapTasks === 0
      ? 0
      : Math.round((completedRoadmapTasks / totalRoadmapTasks) * 100);

  const totalWeeklyGoals = weeklyGoals.length;
  const completedWeeklyGoals = weeklyGoals.filter((g) => g.completed).length;
  const weeklyGoalsPercent =
    totalWeeklyGoals === 0
      ? 0
      : Math.round((completedWeeklyGoals / totalWeeklyGoals) * 100);

  const totalProjects = projects.length;
  const projectsInProgressOrDone = projects.filter((p) => {
    const status = projectStatuses[p.id];
    return status === 'in_progress' || status === 'completed';
  }).length;
  const completedProjects = projects.filter(
    (p) => projectStatuses[p.id] === 'completed'
  ).length;
  const projectPercent =
    totalProjects === 0
      ? 0
      : Math.round((completedProjects / totalProjects) * 100);

  // Weighted overall journey readiness: skills 40%, roadmap 35%, weekly goals 15%, projects 10%
  const overallProgressPercent = Math.round(
    readinessPercent * 0.4 +
      roadmapPercent * 0.35 +
      weeklyGoalsPercent * 0.15 +
      projectPercent * 0.1
  );

  return {
    totalRoadmapTasks,
    completedRoadmapTasks,
    roadmapPercent,
    completedWeeklyGoals,
    totalWeeklyGoals,
    weeklyGoalsPercent,
    projectsInProgressOrDone,
    totalProjects,
    overallProgressPercent,
  };
}

export function filterOpportunities(
  opportunities: Opportunity[],
  filters: {
    category: 'All' | OpportunityCategory;
    verification: 'all' | OpportunityVerification;
    query: string;
  }
): Opportunity[] {
  const q = filters.query.trim().toLowerCase();

  return opportunities.filter((item) => {
    if (filters.category !== 'All' && item.category !== filters.category) {
      return false;
    }
    if (
      filters.verification !== 'all' &&
      item.verification !== filters.verification
    ) {
      return false;
    }
    if (!q) return true;

    const haystack = [
      item.title,
      item.organization,
      item.description,
      item.eligibility,
      ...item.tags,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}

export interface ProfileValidationErrors {
  name?: string;
  degree?: string;
  branch?: string;
  year?: string;
  interests?: string;
  skills?: string;
  careerGoal?: string;
}

export function validateStudentProfile(
  profile: Omit<StudentProfile, 'updatedAt'>
): ProfileValidationErrors {
  const errors: ProfileValidationErrors = {};

  if (!profile.name.trim()) {
    errors.name = 'Please enter your name.';
  }
  if (!profile.degree.trim()) {
    errors.degree = 'Please enter your degree (e.g., B.Tech, B.E., B.Sc).';
  }
  if (!profile.branch.trim()) {
    errors.branch = 'Please enter your engineering branch or major.';
  }
  if (!profile.year.trim()) {
    errors.year = 'Please select your current year of study.';
  }
  if (profile.interests.length === 0) {
    errors.interests = 'Add at least one technical or career interest.';
  }
  if (profile.skills.length === 0) {
    errors.skills = 'Add at least one current skill (even beginner level like C or HTML).';
  }
  if (!profile.careerGoal.trim()) {
    errors.careerGoal = 'Describe what you hope to explore or achieve.';
  }

  return errors;
}

export function isCareerPlanStale(
  planCareerTitle: string | null | undefined,
  activeCareerTitle: string | null | undefined
): boolean {
  const plan = (planCareerTitle ?? '').trim().toLowerCase();
  const active = (activeCareerTitle ?? '').trim().toLowerCase();
  if (!plan || !active) return false;
  return plan !== active;
}

export function formatRoadmapMarkdown(
  roadmap: LearningRoadmap,
  completedTaskIds: string[]
): string {
  const completedSet = new Set(completedTaskIds);
  const totalTasks = roadmap.weeks.reduce(
    (sum, w) => sum + w.dailyTasks.length,
    0
  );
  const completedCount = roadmap.weeks.reduce(
    (sum, w) =>
      sum + w.dailyTasks.filter((t) => completedSet.has(t.id)).length,
    0
  );

  const lines: string[] = [
    `# PathPilot AI — ${roadmap.careerTitle} Roadmap`,
    '',
    `**Duration:** ${roadmap.estimatedWeeks} Weeks  `,
    `**Progress:** ${completedCount} / ${totalTasks} daily tasks completed`,
    '',
    roadmap.overview,
    '',
  ];

  for (const week of roadmap.weeks) {
    lines.push(`## Week ${week.weekNumber}: ${week.title}`);
    lines.push(`- **Weekly Goal:** ${week.focusOutcome}`);
    if (week.topics.length > 0) {
      lines.push(`- **Topics:** ${week.topics.join(', ')}`);
    }
    lines.push('');
    for (const task of week.dailyTasks) {
      const box = completedSet.has(task.id) ? '[x]' : '[ ]';
      lines.push(
        `- ${box} **${task.dayLabel}** (${task.durationMinutes}m): ${task.task}`
      );
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
};

export function formatProjectsMarkdown(
  projects: CareerProject[],
  projectStatuses: Record<string, ProjectStatus>,
  careerTitle: string
): string {
  const lines: string[] = [
    `# PathPilot AI — ${careerTitle} Portfolio Projects`,
    '',
    `Total Projects: ${projects.length}`,
    '',
  ];

  for (const project of projects) {
    const status = PROJECT_STATUS_LABELS[projectStatuses[project.id] ?? 'not_started'];
    lines.push(`## ${project.title} (${project.level})`);
    lines.push(`- **Status:** ${status}`);
    lines.push(`- **Estimated Effort:** ${project.estimatedHours} hrs`);
    lines.push(`- **Summary:** ${project.summary}`);
    if (project.skillsApplied.length > 0) {
      lines.push(`- **Skills Practiced:** ${project.skillsApplied.join(', ')}`);
    }
    if (project.deliverables.length > 0) {
      lines.push('- **Deliverables:**');
      for (const item of project.deliverables) {
        lines.push(`  - ${item}`);
      }
    }
    lines.push(`- **Why It Matters:** ${project.whyItMatters}`);
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

