import type {
  AcademicTimelineContext,
  CareerPath,
  CareerProject,
  CareerReadinessEvidence,
  DailyTask,
  EducationLevel,
  LearningRoadmap,
  MissingSkillGuidance,
  Opportunity,
  OpportunityCategory,
  OpportunityMatchResult,
  OpportunityTrackingStatus,
  OpportunityVerification,
  PersonalizedNextAction,
  PortfolioProjectDescription,
  ProjectDifficulty,
  ProjectEvidence,
  ProjectStatus,
  RoadmapWeek,
  SkillEvidenceItem,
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

const VALID_EDUCATION_LEVELS: ReadonlySet<string> = new Set<EducationLevel>([
  'Undergraduate (Bachelor)',
  'Diploma / Associate',
  'Postgraduate (Master)',
  'High School / Pre-University',
]);

const VALID_PROJECT_LEVELS: ReadonlySet<string> = new Set<ProjectDifficulty>([
  'Beginner',
  'Intermediate',
  'Advanced',
]);

const VALID_PROJECT_STATUSES: ReadonlySet<string> = new Set<ProjectStatus>([
  'not_started',
  'in_progress',
  'completed',
]);

const VALID_OPPORTUNITY_CATEGORIES: ReadonlySet<string> =
  new Set<OpportunityCategory>([
    'Hackathon',
    'Internship',
    'Certification',
    'Scholarship',
  ]);

const VALID_OPPORTUNITY_STATUSES: ReadonlySet<string> =
  new Set<OpportunityTrackingStatus>(['none', 'saved', 'applied', 'completed']);

export function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function isEducationLevel(val: unknown): val is EducationLevel {
  return typeof val === 'string' && VALID_EDUCATION_LEVELS.has(val);
}

export function isProjectDifficulty(val: unknown): val is ProjectDifficulty {
  return typeof val === 'string' && VALID_PROJECT_LEVELS.has(val);
}

export function isProjectStatus(val: unknown): val is ProjectStatus {
  return typeof val === 'string' && VALID_PROJECT_STATUSES.has(val);
}

export function isOpportunityCategory(val: unknown): val is OpportunityCategory {
  return typeof val === 'string' && VALID_OPPORTUNITY_CATEGORIES.has(val);
}

export function isOpportunityTrackingStatus(
  val: unknown
): val is OpportunityTrackingStatus {
  return typeof val === 'string' && VALID_OPPORTUNITY_STATUSES.has(val);
}

let uniqueIdCounter = 0;

export function createUniqueId(prefix: string): string {
  const safePrefix = prefix.trim() || 'id';
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `${safePrefix}-${globalThis.crypto.randomUUID()}`;
  }
  uniqueIdCounter += 1;
  return `${safePrefix}-${Date.now()}-${uniqueIdCounter}`;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function sanitizeSafeExternalUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function normalizeSkill(raw: string): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return SKILL_ALIASES[cleaned] ?? cleaned;
}

export function parseCommaSeparatedList(input: string): string[] {
  if (typeof input !== 'string') return [];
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

export function mergeUniqueListItems(
  existing: string[],
  pendingCommaInput: string
): string[] {
  const safeExisting = Array.isArray(existing) ? existing : [];
  const parsed = parseCommaSeparatedList(pendingCommaInput);
  if (parsed.length === 0) return safeExisting;

  const seen = new Set(safeExisting.map((item) => normalizeSkill(item)));
  const merged = [...safeExisting];
  for (const item of parsed) {
    const key = normalizeSkill(item);
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

export function normalizeCareerPaths(rawCareers: unknown): CareerPath[] {
  if (!Array.isArray(rawCareers)) return [];

  const seenIds = new Set<string>();
  const normalized: CareerPath[] = [];

  for (const item of rawCareers) {
    if (!isPlainRecord(item)) continue;
    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!rawId || !title) continue;

    let uniqueId = rawId;
    let suffix = 2;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${rawId}-${suffix++}`;
    }
    seenIds.add(uniqueId);

    normalized.push({
      id: uniqueId,
      title,
      tagline: typeof item.tagline === 'string' ? item.tagline.trim() : '',
      matchReason:
        typeof item.matchReason === 'string' ? item.matchReason.trim() : '',
      dayInTheLife:
        typeof item.dayInTheLife === 'string' ? item.dayInTheLife.trim() : '',
      entryRoles: toStringArray(item.entryRoles),
      requiredSkills: toStringArray(item.requiredSkills),
      growthOutlook:
        typeof item.growthOutlook === 'string' ? item.growthOutlook.trim() : '',
      typicalTimeline:
        typeof item.typicalTimeline === 'string'
          ? item.typicalTimeline.trim()
          : '',
    });

    if (normalized.length >= 3) break;
  }

  return normalized;
}

export function resolveSelectedCareerId(
  careers: CareerPath[],
  prevSelectedId: string | null
): string | null {
  if (!Array.isArray(careers) || careers.length === 0) return null;
  if (
    prevSelectedId &&
    careers.some((c) => c && c.id === prevSelectedId)
  ) {
    return prevSelectedId;
  }
  return careers[0]?.id ?? null;
}

export function normalizeLearningRoadmap(
  rawRoadmap: unknown,
  fallbackCareerTitle = ''
): LearningRoadmap | null {
  if (!isPlainRecord(rawRoadmap)) {
    return null;
  }

  if (!Array.isArray(rawRoadmap.weeks)) return null;

  const seenTaskIds = new Set<string>();
  const weeks: RoadmapWeek[] = [];

  rawRoadmap.weeks.forEach((rawWeek, weekIdx) => {
    if (!isPlainRecord(rawWeek)) return;
    const weekNumber =
      typeof rawWeek.weekNumber === 'number' &&
      Number.isFinite(rawWeek.weekNumber) &&
      rawWeek.weekNumber > 0
        ? Math.round(rawWeek.weekNumber)
        : weekIdx + 1;

    const rawTasks = Array.isArray(rawWeek.dailyTasks) ? rawWeek.dailyTasks : [];
    const dailyTasks: DailyTask[] = [];
    rawTasks.forEach((rawTask, taskIdx) => {
      if (!isPlainRecord(rawTask)) return;
      const taskText = typeof rawTask.task === 'string' ? rawTask.task.trim() : '';
      if (!taskText) return;
      const baseId =
        typeof rawTask.id === 'string' && rawTask.id.trim()
          ? rawTask.id.trim()
          : `w${weekNumber}-t${taskIdx + 1}`;
      let uniqueTaskId = baseId;
      let suffix = 2;
      while (seenTaskIds.has(uniqueTaskId)) {
        uniqueTaskId = `${baseId}-${suffix++}`;
      }
      seenTaskIds.add(uniqueTaskId);

      const durationMinutes =
        typeof rawTask.durationMinutes === 'number' &&
        Number.isFinite(rawTask.durationMinutes) &&
        rawTask.durationMinutes >= 0
          ? Math.round(rawTask.durationMinutes)
          : 30;

      dailyTasks.push({
        id: uniqueTaskId,
        dayLabel:
          typeof rawTask.dayLabel === 'string' && rawTask.dayLabel.trim()
            ? rawTask.dayLabel.trim()
            : `Day ${taskIdx + 1}`,
        task: taskText,
        durationMinutes,
      });
    });

    const title =
      typeof rawWeek.title === 'string' && rawWeek.title.trim()
        ? rawWeek.title.trim()
        : `Week ${weekNumber}`;

    weeks.push({
      weekNumber,
      title,
      focusOutcome:
        typeof rawWeek.focusOutcome === 'string'
          ? rawWeek.focusOutcome.trim()
          : '',
      topics: toStringArray(rawWeek.topics),
      dailyTasks,
    });
  });

  if (weeks.length === 0) return null;

  const careerTitle =
    (typeof rawRoadmap.careerTitle === 'string'
      ? rawRoadmap.careerTitle.trim()
      : '') ||
    fallbackCareerTitle.trim() ||
    'Target Career';

  return {
    careerTitle,
    overview:
      typeof rawRoadmap.overview === 'string' ? rawRoadmap.overview.trim() : '',
    estimatedWeeks: weeks.length,
    generatedAt:
      typeof rawRoadmap.generatedAt === 'string' && rawRoadmap.generatedAt.trim()
        ? rawRoadmap.generatedAt
        : new Date().toISOString(),
    weeks,
  };
}

export function normalizeCareerProjects(rawProjects: unknown): CareerProject[] {
  if (!Array.isArray(rawProjects)) return [];

  const seenIds = new Set<string>();
  const projects: CareerProject[] = [];

  rawProjects.forEach((item, idx) => {
    if (!isPlainRecord(item)) return;
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    if (!title) return;

    const baseId =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `project-${idx + 1}`;
    let uniqueId = baseId;
    let suffix = 2;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${baseId}-${suffix++}`;
    }
    seenIds.add(uniqueId);

    const level: ProjectDifficulty = isProjectDifficulty(item.level)
      ? item.level
      : 'Beginner';

    const estimatedHours =
      typeof item.estimatedHours === 'number' &&
      Number.isFinite(item.estimatedHours) &&
      item.estimatedHours >= 0
        ? Math.round(item.estimatedHours)
        : 0;

    projects.push({
      id: uniqueId,
      title,
      level,
      summary: typeof item.summary === 'string' ? item.summary.trim() : '',
      skillsApplied: toStringArray(item.skillsApplied),
      deliverables: toStringArray(item.deliverables),
      estimatedHours,
      whyItMatters:
        typeof item.whyItMatters === 'string' ? item.whyItMatters.trim() : '',
    });
  });

  return projects;
}

function buildNormalizedSkillPool(skills: string[]): {
  exactSet: Set<string>;
  matchable: string[];
} {
  const exactSet = new Set<string>();
  const matchable: string[] = [];
  for (let i = 0; i < skills.length; i++) {
    const norm = normalizeSkill(skills[i]);
    if (norm && !exactSet.has(norm)) {
      exactSet.add(norm);
      if (norm.length >= 3) {
        matchable.push(norm);
      }
    }
  }
  return { exactSet, matchable };
}

function isRequiredSkillMatched(
  normRequired: string,
  pool: { exactSet: Set<string>; matchable: string[] }
): boolean {
  if (!normRequired) return false;
  if (pool.exactSet.has(normRequired)) return true;
  if (normRequired.length >= 3) {
    for (let i = 0; i < pool.matchable.length; i++) {
      const owned = pool.matchable[i];
      if (owned.includes(normRequired) || normRequired.includes(owned)) {
        return true;
      }
    }
  }
  return false;
}

export function analyzeSkillGap(
  studentSkills: string[],
  requiredSkills: string[]
): SkillGapResult {
  const safeStudentSkills = Array.isArray(studentSkills) ? studentSkills : [];
  const safeRequiredSkills = Array.isArray(requiredSkills) ? requiredSkills : [];
  const pool = buildNormalizedSkillPool(safeStudentSkills);

  const completedSkills: string[] = [];
  const missingSkills: string[] = [];
  const seenRequired = new Set<string>();

  for (const req of safeRequiredSkills) {
    if (typeof req !== 'string') continue;
    const trimmed = req.trim();
    if (!trimmed) continue;
    const normReq = normalizeSkill(trimmed);
    if (!normReq || seenRequired.has(normReq)) continue;
    seenRequired.add(normReq);

    if (isRequiredSkillMatched(normReq, pool)) {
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

export function analyzeCareerReadinessEvidence(params: {
  studentSkills: string[];
  requiredSkills: string[];
  projects?: CareerProject[];
  projectStatuses?: Record<string, ProjectStatus>;
  roadmap?: LearningRoadmap | null;
}): CareerReadinessEvidence {
  const safeStudentSkills = Array.isArray(params?.studentSkills)
    ? params.studentSkills
    : [];
  const safeRequiredSkills = Array.isArray(params?.requiredSkills)
    ? params.requiredSkills
    : [];
  const safeProjects = Array.isArray(params?.projects) ? params.projects : [];
  const safeStatuses =
    params?.projectStatuses && isPlainRecord(params.projectStatuses)
      ? params.projectStatuses
      : {};
  const roadmap = params?.roadmap ?? null;

  const studentPool = buildNormalizedSkillPool(safeStudentSkills);

  const completedProjectEntries = safeProjects
    .filter(
      (project) =>
        Boolean(project) &&
        typeof project.id === 'string' &&
        safeStatuses[project.id] === 'completed'
    )
    .map((project) => ({
      title: project.title,
      pool: buildNormalizedSkillPool(toStringArray(project.skillsApplied)),
    }));

  const studiedSkills: string[] = [];
  const demonstratedSkills: string[] = [];
  const skillEvidence: SkillEvidenceItem[] = [];
  const missingSkills: string[] = [];
  const missingSkillGuidance: MissingSkillGuidance[] = [];
  const seenRequired = new Set<string>();

  for (const req of safeRequiredSkills) {
    if (typeof req !== 'string') continue;
    const trimmed = req.trim();
    if (!trimmed) continue;
    const normReq = normalizeSkill(trimmed);
    if (!normReq || seenRequired.has(normReq)) continue;
    seenRequired.add(normReq);

    const provingProjects: string[] = [];
    for (const entry of completedProjectEntries) {
      if (isRequiredSkillMatched(normReq, entry.pool)) {
        provingProjects.push(entry.title);
      }
    }

    if (provingProjects.length > 0) {
      demonstratedSkills.push(trimmed);
      skillEvidence.push({
        skill: trimmed,
        evidenceType: 'demonstrated',
        projectTitles: provingProjects,
      });
    } else if (isRequiredSkillMatched(normReq, studentPool)) {
      studiedSkills.push(trimmed);
      skillEvidence.push({
        skill: trimmed,
        evidenceType: 'studied',
        projectTitles: [],
      });
    } else {
      missingSkills.push(trimmed);
      missingSkillGuidance.push(
        buildMissingSkillGuidance(trimmed, normReq, roadmap, safeProjects)
      );
    }
  }

  const totalRequired =
    demonstratedSkills.length + studiedSkills.length + missingSkills.length;
  const studiedCount = studiedSkills.length;
  const demonstratedCount = demonstratedSkills.length;
  const missingCount = missingSkills.length;

  const skillCoveragePercent =
    totalRequired === 0
      ? 0
      : Math.round(((demonstratedCount + studiedCount) / totalRequired) * 100);
  const evidenceVerifiedPercent =
    totalRequired === 0
      ? 0
      : Math.round((demonstratedCount / totalRequired) * 100);
  const transparentScorePercent =
    totalRequired === 0
      ? 0
      : Math.round(
          ((demonstratedCount * 1.0 + studiedCount * 0.65) / totalRequired) * 100
        );

  return {
    studiedSkills,
    demonstratedSkills,
    skillEvidence,
    missingSkills,
    missingSkillGuidance,
    totalRequired,
    studiedCount,
    demonstratedCount,
    missingCount,
    skillCoveragePercent,
    evidenceVerifiedPercent,
    transparentScorePercent,
    formulaSummary:
      '100% credit per project-demonstrated skill + 65% credit per studied/self-reported skill.',
  };
}

function buildMissingSkillGuidance(
  skill: string,
  normSkill: string,
  roadmap: LearningRoadmap | null,
  projects: CareerProject[]
): MissingSkillGuidance {
  if (roadmap && Array.isArray(roadmap.weeks)) {
    for (const week of roadmap.weeks) {
      if (!week) continue;
      const weekBlob = [
        week.title,
        week.focusOutcome,
        ...(Array.isArray(week.topics) ? week.topics : []),
      ]
        .join(' ')
        .toLowerCase();
      if (normSkill.length >= 2 && weekBlob.includes(normSkill)) {
        return {
          skill,
          sourceHint: `Roadmap · Week ${week.weekNumber}: ${week.title}`,
          actionTip: `Follow Week ${week.weekNumber} ("${week.focusOutcome || week.title}") and complete its hands-on tasks.`,
        };
      }
      if (Array.isArray(week.dailyTasks)) {
        for (const task of week.dailyTasks) {
          if (task && typeof task.task === 'string' && task.task.toLowerCase().includes(normSkill)) {
            return {
              skill,
              sourceHint: `Roadmap · Week ${week.weekNumber} (${task.dayLabel})`,
              actionTip: `Complete "${task.task}" (${task.durationMinutes}m), then build a small demo using ${skill}.`,
            };
          }
        }
      }
    }
  }

  for (const project of projects) {
    if (!project) continue;
    const pool = buildNormalizedSkillPool(toStringArray(project.skillsApplied));
    if (isRequiredSkillMatched(normSkill, pool)) {
      return {
        skill,
        sourceHint: `Project · ${project.title} (${project.level})`,
        actionTip: `Build "${project.title}" to practice ${skill} and turn it into project-verified evidence.`,
      };
    }
  }

  return {
    skill,
    sourceHint: 'Hands-on mini sprint',
    actionTip: `Study core ${skill} fundamentals, complete a 45-minute coding exercise, and push a small working sample to GitHub.`,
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
  const roadmap = params?.roadmap ?? null;
  const completedTaskIds = Array.isArray(params?.completedTaskIds)
    ? params.completedTaskIds
    : [];
  const weeklyGoals = Array.isArray(params?.weeklyGoals) ? params.weeklyGoals : [];
  const projects = Array.isArray(params?.projects) ? params.projects : [];
  const projectStatuses =
    params?.projectStatuses &&
    typeof params.projectStatuses === 'object' &&
    !Array.isArray(params.projectStatuses)
      ? params.projectStatuses
      : {};
  const safeReadiness = clampPercent(params?.readinessPercent ?? 0);

  const completedSet = new Set<string>();
  for (let i = 0; i < completedTaskIds.length; i++) {
    const id = completedTaskIds[i];
    if (typeof id === 'string') completedSet.add(id);
  }

  let totalRoadmapTasks = 0;
  let completedRoadmapTasks = 0;
  if (roadmap && Array.isArray(roadmap.weeks)) {
    for (let w = 0; w < roadmap.weeks.length; w++) {
      const week = roadmap.weeks[w];
      if (!week || !Array.isArray(week.dailyTasks)) continue;
      for (let t = 0; t < week.dailyTasks.length; t++) {
        const task = week.dailyTasks[t];
        if (task && typeof task.id === 'string' && task.id) {
          totalRoadmapTasks += 1;
          if (completedSet.has(task.id)) {
            completedRoadmapTasks += 1;
          }
        }
      }
    }
  }
  const roadmapPercent =
    totalRoadmapTasks === 0
      ? 0
      : Math.round((completedRoadmapTasks / totalRoadmapTasks) * 100);

  const totalWeeklyGoals = weeklyGoals.length;
  let completedWeeklyGoals = 0;
  for (let i = 0; i < totalWeeklyGoals; i++) {
    if (weeklyGoals[i]?.completed) completedWeeklyGoals += 1;
  }
  const weeklyGoalsPercent =
    totalWeeklyGoals === 0
      ? 0
      : Math.round((completedWeeklyGoals / totalWeeklyGoals) * 100);

  const totalProjects = projects.length;
  let projectsInProgressOrDone = 0;
  let completedProjects = 0;
  for (let i = 0; i < totalProjects; i++) {
    const id = projects[i]?.id;
    if (!id) continue;
    const status = projectStatuses[id];
    if (status === 'completed') {
      projectsInProgressOrDone += 1;
      completedProjects += 1;
    } else if (status === 'in_progress') {
      projectsInProgressOrDone += 1;
    }
  }
  const projectPercent =
    totalProjects === 0
      ? 0
      : Math.round((completedProjects / totalProjects) * 100);

  // Weighted overall journey readiness: skills 40%, roadmap 35%, weekly goals 15%, projects 10%
  const overallProgressPercent = Math.round(
    safeReadiness * 0.4 +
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
  if (!Array.isArray(opportunities)) return [];
  const category = filters?.category ?? 'All';
  const verification = filters?.verification ?? 'all';
  const q =
    typeof filters?.query === 'string' ? filters.query.trim().toLowerCase() : '';

  return opportunities.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    if (category !== 'All' && item.category !== category) {
      return false;
    }
    if (verification !== 'all' && item.verification !== verification) {
      return false;
    }
    if (!q) return true;

    const tags = Array.isArray(item.tags) ? item.tags : [];
    const haystack = [
      typeof item.title === 'string' ? item.title : '',
      typeof item.organization === 'string' ? item.organization : '',
      typeof item.description === 'string' ? item.description : '',
      typeof item.eligibility === 'string' ? item.eligibility : '',
      ...tags.filter((t): t is string => typeof t === 'string'),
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
  semester?: string;
  interests?: string;
  skills?: string;
  careerGoal?: string;
}

export function validateStudentProfile(
  profile: Omit<StudentProfile, 'updatedAt'>
): ProfileValidationErrors {
  const errors: ProfileValidationErrors = {};
  const safe: Record<string, unknown> = isPlainRecord(profile) ? profile : {};

  const name = typeof safe.name === 'string' ? safe.name.trim() : '';
  const degree = typeof safe.degree === 'string' ? safe.degree.trim() : '';
  const branch = typeof safe.branch === 'string' ? safe.branch.trim() : '';
  const year = typeof safe.year === 'string' ? safe.year.trim() : '';
  const semester = typeof safe.semester === 'string' ? safe.semester.trim() : '';
  const careerGoal =
    typeof safe.careerGoal === 'string' ? safe.careerGoal.trim() : '';
  const interests = toStringArray(safe.interests);
  const skills = toStringArray(safe.skills);

  if (!name) {
    errors.name = 'Please enter your name.';
  } else if (name.length > 100) {
    errors.name = 'Name must be at most 100 characters.';
  }

  if (!degree) {
    errors.degree = 'Please enter your degree (e.g., B.Tech, B.E., B.Sc).';
  } else if (degree.length > 80) {
    errors.degree = 'Degree program must be at most 80 characters.';
  }

  if (!branch) {
    errors.branch = 'Please enter your engineering branch or major.';
  } else if (branch.length > 120) {
    errors.branch = 'Branch / Major must be at most 120 characters.';
  }

  if (!year) {
    errors.year = 'Please select your current year of study.';
  } else if (year.length > 60) {
    errors.year = 'Current year must be at most 60 characters.';
  }

  if (semester && semester.length > 40) {
    errors.semester = 'Current semester must be at most 40 characters.';
  }

  if (interests.length === 0) {
    errors.interests = 'Add at least one technical or career interest.';
  } else if (interests.length > 25) {
    errors.interests = 'Keep interests to 25 items or fewer.';
  }

  if (skills.length === 0) {
    errors.skills =
      'Add at least one current skill (even beginner level like C or HTML).';
  } else if (skills.length > 40) {
    errors.skills = 'Keep current skills to 40 items or fewer.';
  }

  if (!careerGoal) {
    errors.careerGoal = 'Describe what you hope to explore or achieve.';
  } else if (careerGoal.length > 400) {
    errors.careerGoal = 'Career goal must be at most 400 characters.';
  }

  return errors;
}

export function isCareerPlanStale(
  planCareerTitle: string | null | undefined,
  activeCareerTitle: string | null | undefined
): boolean {
  const plan =
    typeof planCareerTitle === 'string' ? planCareerTitle.trim().toLowerCase() : '';
  const active =
    typeof activeCareerTitle === 'string'
      ? activeCareerTitle.trim().toLowerCase()
      : '';
  if (!plan || !active) return false;
  return plan !== active;
}

export function formatRoadmapMarkdown(
  roadmap: LearningRoadmap,
  completedTaskIds: string[]
): string {
  const weeks = Array.isArray(roadmap?.weeks) ? roadmap.weeks : [];
  const completedSet = new Set(
    Array.isArray(completedTaskIds)
      ? completedTaskIds.filter((id): id is string => typeof id === 'string')
      : []
  );

  const totalTasks = weeks.reduce(
    (sum, w) => sum + (Array.isArray(w?.dailyTasks) ? w.dailyTasks.length : 0),
    0
  );
  const completedCount = weeks.reduce(
    (sum, w) =>
      sum +
      (Array.isArray(w?.dailyTasks)
        ? w.dailyTasks.filter((t) => t && completedSet.has(t.id)).length
        : 0),
    0
  );

  const careerTitle =
    typeof roadmap?.careerTitle === 'string' && roadmap.careerTitle.trim()
      ? roadmap.careerTitle.trim()
      : 'Target Career';
  const estimatedWeeks =
    typeof roadmap?.estimatedWeeks === 'number' &&
    Number.isFinite(roadmap.estimatedWeeks) &&
    roadmap.estimatedWeeks >= 0
      ? roadmap.estimatedWeeks
      : weeks.length;
  const overview =
    typeof roadmap?.overview === 'string' ? roadmap.overview.trim() : '';

  const lines: string[] = [
    `# PathPilot AI — ${careerTitle} Roadmap`,
    '',
    `**Duration:** ${estimatedWeeks} Weeks  `,
    `**Progress:** ${completedCount} / ${totalTasks} daily tasks completed`,
    '',
  ];

  if (overview) {
    lines.push(overview, '');
  }

  for (const week of weeks) {
    if (!week) continue;
    const topics = toStringArray(week.topics);
    const dailyTasks = Array.isArray(week.dailyTasks) ? week.dailyTasks : [];

    lines.push(`## Week ${week.weekNumber}: ${week.title}`);
    lines.push(`- **Weekly Goal:** ${week.focusOutcome ?? ''}`);
    if (topics.length > 0) {
      lines.push(`- **Topics:** ${topics.join(', ')}`);
    }
    lines.push('');
    for (const task of dailyTasks) {
      if (!task) continue;
      const box = completedSet.has(task.id) ? '[x]' : '[ ]';
      const mins =
        typeof task.durationMinutes === 'number' &&
        Number.isFinite(task.durationMinutes)
          ? task.durationMinutes
          : 0;
      lines.push(`- ${box} **${task.dayLabel}** (${mins}m): ${task.task}`);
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
  careerTitle: string,
  projectEvidence?: Record<string, ProjectEvidence>
): string {
  const safeProjects = Array.isArray(projects)
    ? projects.filter((p): p is CareerProject => Boolean(p && typeof p === 'object'))
    : [];
  const statuses =
    projectStatuses &&
    typeof projectStatuses === 'object' &&
    !Array.isArray(projectStatuses)
      ? projectStatuses
      : {};
  const evidenceMap =
    projectEvidence && isPlainRecord(projectEvidence) ? projectEvidence : {};
  const safeCareerTitle =
    typeof careerTitle === 'string' && careerTitle.trim()
      ? careerTitle.trim()
      : 'Target Career';

  const lines: string[] = [
    `# PathPilot AI — ${safeCareerTitle} Portfolio Projects`,
    '',
    `Total Projects: ${safeProjects.length}`,
    '',
  ];

  for (const project of safeProjects) {
    const rawStatus = statuses[project.id];
    const status = PROJECT_STATUS_LABELS[rawStatus] ?? 'Not Started';
    const skillsApplied = toStringArray(project.skillsApplied);
    const deliverables = toStringArray(project.deliverables);
    const estimatedHours =
      typeof project.estimatedHours === 'number' &&
      Number.isFinite(project.estimatedHours)
        ? project.estimatedHours
        : 0;
    const evidence = evidenceMap[project.id];

    lines.push(`## ${project.title} (${project.level})`);
    lines.push(`- **Status:** ${status}`);
    lines.push(`- **Estimated Effort:** ${estimatedHours} hrs`);
    lines.push(`- **Summary:** ${project.summary ?? ''}`);
    if (skillsApplied.length > 0) {
      lines.push(`- **Skills Practiced:** ${skillsApplied.join(', ')}`);
    }
    if (deliverables.length > 0) {
      lines.push('- **Deliverables:**');
      for (const item of deliverables) {
        lines.push(`  - ${item}`);
      }
    }
    lines.push(`- **Why It Matters:** ${project.whyItMatters ?? ''}`);
    if (evidence) {
      if (evidence.repoUrl) {
        lines.push(`- **Repository Evidence:** ${evidence.repoUrl}`);
      }
      if (evidence.demoUrl) {
        lines.push(`- **Live Demo:** ${evidence.demoUrl}`);
      }
      if (evidence.notes.trim()) {
        lines.push(`- **Build Reflection:** ${evidence.notes.trim()}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

// ---------------------------------------------------------------------------
// 1. Semester-Aware Career Planning
// ---------------------------------------------------------------------------

export const SEMESTER_OPTIONS = [
  'Semester 1',
  'Semester 2',
  'Semester 3',
  'Semester 4',
  'Semester 5',
  'Semester 6',
  'Semester 7',
  'Semester 8',
];

export function inferDefaultSemesterForYear(year: string): string {
  const lower = typeof year === 'string' ? year.trim().toLowerCase() : '';
  if (lower.includes('4th') || lower.includes('final')) return 'Semester 7';
  if (lower.includes('3rd')) return 'Semester 5';
  if (lower.includes('2nd')) return 'Semester 3';
  return 'Semester 1';
}

export function parseSemesterNumber(
  semester?: string,
  year?: string
): number {
  const semText = typeof semester === 'string' ? semester.trim() : '';
  const explicitMatch = semText.match(/([1-8])/);
  if (explicitMatch) {
    return Number(explicitMatch[1]);
  }
  const inferred = inferDefaultSemesterForYear(year ?? '');
  const inferredMatch = inferred.match(/([1-8])/);
  return inferredMatch ? Number(inferredMatch[1]) : 1;
}

export function getAcademicTimelineContext(
  year: string,
  semester?: string,
  educationLevel?: EducationLevel
): AcademicTimelineContext {
  const semesterNumber = parseSemesterNumber(semester, year);
  const semesterLabel =
    typeof semester === 'string' && semester.trim()
      ? semester.trim()
      : inferDefaultSemesterForYear(year);

  if (educationLevel === 'High School / Pre-University') {
    return {
      semesterLabel: semesterLabel || 'Pre-University',
      semesterNumber: 1,
      phaseTitle: 'Pre-University Foundations & Curiosity',
      academicFocus:
        'Connect school math and introductory programming with small public mini-projects before college.',
      recommendedWeeklyHours: 5,
    };
  }

  if (semesterNumber <= 2) {
    return {
      semesterLabel,
      semesterNumber,
      phaseTitle: 'Foundational Exploration & Core Coding',
      academicFocus:
        'Pair your introductory coursework (programming labs, discrete math) with Git habits and 1 beginner project.',
      recommendedWeeklyHours: 6,
    };
  }

  if (semesterNumber <= 4) {
    return {
      semesterLabel,
      semesterNumber,
      phaseTitle: 'Skill Depth & Early Internship Prep',
      academicFocus:
        'Bridge core data structures and DBMS/OS coursework with applied full-stack or domain projects for sophomore programs.',
      recommendedWeeklyHours: 8,
    };
  }

  if (semesterNumber <= 6) {
    return {
      semesterLabel,
      semesterNumber,
      phaseTitle: 'Internship Execution & Production Systems',
      academicFocus:
        'Align systems labs and electives with production-grade projects, open-source PRs, and summer internship applications.',
      recommendedWeeklyHours: 10,
    };
  }

  return {
    semesterLabel,
    semesterNumber,
    phaseTitle: 'Full-Time Placement & Capstone Polish',
    academicFocus:
      'Convert your senior capstone and internship work into verified portfolio case studies and targeted role interviews.',
    recommendedWeeklyHours: 8,
  };
}

export function generateSemesterWeeklyGoals(params: {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
}): WeeklyGoal[] {
  const profile = params.profile;
  const activeCareer = params.activeCareer;
  const skillGap = params.skillGap;
  const timeline = getAcademicTimelineContext(
    profile.year,
    profile.semester,
    profile.educationLevel
  );
  const nowIso = new Date().toISOString();
  const semesterTag = `${profile.year} · ${timeline.semesterLabel}`;
  const careerLabel =
    activeCareer?.title ||
    (profile.branch ? `${profile.branch}` : 'engineering');
  const focusSkill =
    skillGap?.missingSkills[0] ||
    (Array.isArray(profile.skills) && profile.skills[0]) ||
    'core programming';
  const secondSkill = skillGap?.missingSkills[1] || 'Git & testing';

  if (timeline.semesterNumber <= 2) {
    return [
      {
        id: createUniqueId('goal'),
        title: `Practice ${focusSkill} fundamentals alongside ${timeline.semesterLabel} labs (3 exercises)`,
        targetHours: 3,
        completed: false,
        createdAt: nowIso,
        semesterContext: semesterTag,
      },
      {
        id: createUniqueId('goal'),
        title: `Build & push 1 beginner ${careerLabel} mini-feature with a clear README`,
        targetHours: 2,
        completed: false,
        createdAt: nowIso,
        semesterContext: semesterTag,
      },
      {
        id: createUniqueId('goal'),
        title: `Explore 1 beginner-friendly hackathon or student pack for ${semesterTag}`,
        targetHours: 1,
        completed: false,
        createdAt: nowIso,
        semesterContext: semesterTag,
      },
    ];
  }

  if (timeline.semesterNumber <= 4) {
    return [
      {
        id: createUniqueId('goal'),
        title: `Complete 2 guided sessions on ${focusSkill} for ${careerLabel}`,
        targetHours: 3,
        completed: false,
        createdAt: nowIso,
        semesterContext: semesterTag,
      },
      {
        id: createUniqueId('goal'),
        title: `Advance an intermediate project applying ${secondSkill} with automated tests`,
        targetHours: 3,
        completed: false,
        createdAt: nowIso,
        semesterContext: semesterTag,
      },
      {
        id: createUniqueId('goal'),
        title: `Review eligibility for early-year internships & save 2 ${timeline.semesterLabel} targets`,
        targetHours: 2,
        completed: false,
        createdAt: nowIso,
        semesterContext: semesterTag,
      },
    ];
  }

  if (timeline.semesterNumber <= 6) {
    return [
      {
        id: createUniqueId('goal'),
        title: `Ship a production-ready module using ${focusSkill} for your ${careerLabel} portfolio`,
        targetHours: 4,
        completed: false,
        createdAt: nowIso,
        semesterContext: semesterTag,
      },
      {
        id: createUniqueId('goal'),
        title: `Solve 4 role-relevant technical problems & review ${secondSkill} trade-offs`,
        targetHours: 4,
        completed: false,
        createdAt: nowIso,
        semesterContext: semesterTag,
      },
      {
        id: createUniqueId('goal'),
        title: `Submit or prepare 2 internship / mentorship applications for ${timeline.semesterLabel}`,
        targetHours: 2,
        completed: false,
        createdAt: nowIso,
        semesterContext: semesterTag,
      },
    ];
  }

  return [
    {
      id: createUniqueId('goal'),
      title: `Polish capstone / flagship ${careerLabel} repo with architecture notes & live demo`,
      targetHours: 4,
      completed: false,
      createdAt: nowIso,
      semesterContext: semesterTag,
    },
    {
      id: createUniqueId('goal'),
      title: `Close remaining skill gap (${focusSkill}) with a timed mock deliverable`,
      targetHours: 2,
      completed: false,
      createdAt: nowIso,
      semesterContext: semesterTag,
    },
    {
      id: createUniqueId('goal'),
      title: `Refine portfolio bullets & apply to 3 matching full-time or fellowship openings`,
      targetHours: 2,
      completed: false,
      createdAt: nowIso,
      semesterContext: semesterTag,
    },
  ];
}

// ---------------------------------------------------------------------------
// 3. Project-to-Portfolio Connection
// ---------------------------------------------------------------------------

export function generatePortfolioProjectDescription(params: {
  project: CareerProject;
  status: ProjectStatus;
  evidence?: ProjectEvidence;
  careerTitle: string;
  requiredCareerSkills?: string[];
}): PortfolioProjectDescription {
  const project = params.project;
  const status = params.status;
  const evidence = params.evidence;
  const careerTitle = params.careerTitle.trim() || 'Software Engineering';
  const skills = toStringArray(project.skillsApplied);
  const deliverables = toStringArray(project.deliverables);
  const requiredSkills = toStringArray(params.requiredCareerSkills);

  let matchedCareerSkills = skills;
  if (requiredSkills.length > 0) {
    const requiredPool = buildNormalizedSkillPool(requiredSkills);
    matchedCareerSkills = skills.filter((skill) =>
      isRequiredSkillMatched(normalizeSkill(skill), requiredPool)
    );
  }

  const skillText = skills.length > 0 ? skills.join(', ') : 'core engineering tools';
  const deliverableText =
    deliverables.length > 0
      ? deliverables.slice(0, 3).join(', ')
      : 'modular deliverables and documentation';
  const verb = status === 'completed' ? 'Built' : 'Developing';
  const headline = `${project.title} — ${project.level} ${careerTitle} Project`;

  const noteSnippet = evidence?.notes?.trim()
    ? ` Verified build highlight: ${evidence.notes.trim()}`
    : '';
  const summaryParagraph = `${verb} ${project.title}, a ${project.level.toLowerCase()} ${careerTitle} project applying ${skillText}. ${project.summary ? `${project.summary.replace(/\.$/, '')}. ` : ''}Key deliverables include ${deliverableText}.${noteSnippet}`;

  const resumeBullets: string[] = [
    `${status === 'completed' ? 'Engineered' : 'Architecting'} ${project.title} using ${skillText} to ${project.summary ? project.summary.charAt(0).toLowerCase() + project.summary.slice(1).replace(/\.$/, '') : `solve practical ${careerTitle} workflows`}.`,
    `Delivered ${deliverableText} across a ${project.estimatedHours || 8}-hour build cycle aligned with ${careerTitle} standards.`,
  ];

  if (evidence?.notes?.trim()) {
    resumeBullets.push(`Documented implementation & outcomes: ${evidence.notes.trim().replace(/\.$/, '')}.`);
  } else if (project.whyItMatters.trim()) {
    resumeBullets.push(
      `Demonstrated role-relevant impact: ${project.whyItMatters.trim().replace(/\.$/, '')}.`
    );
  }

  const linkLines: string[] = [];
  if (evidence?.repoUrl) linkLines.push(`- Repository: ${evidence.repoUrl}`);
  if (evidence?.demoUrl) linkLines.push(`- Live Demo: ${evidence.demoUrl}`);

  const markdownBlock = [
    `### ${headline}`,
    summaryParagraph,
    '',
    '**Resume Bullets:**',
    ...resumeBullets.map((b) => `- ${b}`),
    ...(matchedCareerSkills.length > 0
      ? [`- **Verified Career Skills:** ${matchedCareerSkills.join(', ')}`]
      : []),
    ...linkLines,
  ].join('\n');

  return {
    headline,
    summaryParagraph,
    resumeBullets,
    matchedCareerSkills,
    markdownBlock,
  };
}

// ---------------------------------------------------------------------------
// 4. Smart Internship & Opportunity Matching
// ---------------------------------------------------------------------------

const KNOWN_OPPORTUNITY_SKILLS = [
  'Python',
  'JavaScript',
  'TypeScript',
  'React',
  'Node.js',
  'HTML',
  'CSS',
  'Git',
  'SQL',
  'Linux',
  'Docker',
  'REST APIs',
  'Java',
  'C++',
  'C Programming',
  'Cloud Computing',
];

function extractImplicitOpportunitySkills(opportunity: Opportunity): string[] {
  const haystack = [
    opportunity.title,
    opportunity.description,
    opportunity.eligibility,
    ...(Array.isArray(opportunity.tags) ? opportunity.tags : []),
  ]
    .join(' ')
    .toLowerCase();

  return KNOWN_OPPORTUNITY_SKILLS.filter((skill) =>
    haystack.includes(skill.toLowerCase())
  );
}

function checkAcademicEligibility(
  opportunity: Opportunity,
  profile: StudentProfile
): { academicEligible: boolean; note: string; missingReq: string | null } {
  const year = typeof profile.year === 'string' ? profile.year.trim() : '';
  const level = profile.educationLevel;
  const branch = typeof profile.branch === 'string' ? profile.branch.trim() : '';

  if (
    Array.isArray(opportunity.eligibleLevels) &&
    opportunity.eligibleLevels.length > 0 &&
    !opportunity.eligibleLevels.includes(level)
  ) {
    return {
      academicEligible: false,
      note: `Targets ${opportunity.eligibleLevels.join(' / ')} students (your profile: ${level}).`,
      missingReq: `Education level: ${opportunity.eligibleLevels.join(' or ')}`,
    };
  }

  if (
    Array.isArray(opportunity.eligibleYears) &&
    opportunity.eligibleYears.length > 0 &&
    year &&
    !opportunity.eligibleYears.some(
      (y) => y.toLowerCase() === year.toLowerCase()
    )
  ) {
    return {
      academicEligible: false,
      note: `Targets ${opportunity.eligibleYears.join(', ')} (you are in ${year}).`,
      missingReq: `Academic year: ${opportunity.eligibleYears.join(', ')}`,
    };
  }

  if (
    Array.isArray(opportunity.preferredBranches) &&
    opportunity.preferredBranches.length > 0 &&
    branch
  ) {
    const branchLower = branch.toLowerCase();
    const matchesBranch = opportunity.preferredBranches.some((pref) => {
      const pLower = pref.toLowerCase();
      return (
        branchLower.includes(pLower) ||
        pLower.includes(branchLower) ||
        (pLower === 'computer science' && branchLower.includes('cs'))
      );
    });
    if (!matchesBranch) {
      return {
        academicEligible: true,
        note: `Open to ${year || level}; prefers ${opportunity.preferredBranches.join('/')} backgrounds.`,
        missingReq: null,
      };
    }
  }

  // Fallback text-based check for custom opportunities without structured arrays
  const eligLower = (opportunity.eligibility || '').toLowerCase();
  if (
    (!opportunity.eligibleYears || opportunity.eligibleYears.length === 0) &&
    eligLower
  ) {
    if (
      (eligLower.includes('final year') || eligLower.includes('4th year')) &&
      (year.toLowerCase().includes('1st') || year.toLowerCase().includes('incoming'))
    ) {
      return {
        academicEligible: false,
        note: `Listing mentions "${opportunity.eligibility}" while your profile lists ${year}.`,
        missingReq: `Eligibility requirement: ${opportunity.eligibility}`,
      };
    }
  }

  return {
    academicEligible: true,
    note: `Your ${year || level}${profile.semester ? ` (${profile.semester})` : ''} profile fits listed eligibility.`,
    missingReq: null,
  };
}

export function evaluateOpportunityMatch(
  opportunity: Opportunity,
  profile: StudentProfile | null,
  demonstratedSkills: string[] = []
): OpportunityMatchResult {
  if (!profile) {
    return {
      status: 'check_requirements',
      statusLabel: 'Check Requirements',
      matchPercent: 0,
      matchedSkills: [],
      demonstratedMatchedSkills: [],
      missingSkills: toStringArray(opportunity.requiredSkills),
      academicEligible: false,
      qualificationNotes: 'Complete your student profile to evaluate match.',
      missingRequirements: ['Saved student profile'],
    };
  }

  const requiredSkills =
    Array.isArray(opportunity.requiredSkills) &&
    opportunity.requiredSkills.length > 0
      ? toStringArray(opportunity.requiredSkills)
      : extractImplicitOpportunitySkills(opportunity);

  const studentSkills = Array.isArray(profile.skills) ? profile.skills : [];
  const combinedSkills = [...studentSkills, ...demonstratedSkills];
  const gap = analyzeSkillGap(combinedSkills, requiredSkills);
  const demoPool = buildNormalizedSkillPool(demonstratedSkills);

  const demonstratedMatchedSkills = gap.completedSkills.filter((skill) =>
    isRequiredSkillMatched(normalizeSkill(skill), demoPool)
  );

  const academicCheck = checkAcademicEligibility(opportunity, profile);
  const missingRequirements: string[] = [];
  if (academicCheck.missingReq) {
    missingRequirements.push(academicCheck.missingReq);
  }
  if (gap.missingSkills.length > 0) {
    missingRequirements.push(`Build skills: ${gap.missingSkills.join(', ')}`);
  }

  const skillPercent = requiredSkills.length === 0 ? 100 : gap.readinessPercent;
  const academicScore = academicCheck.academicEligible ? 100 : 35;
  const matchPercent = Math.round(skillPercent * 0.65 + academicScore * 0.35);

  let status: OpportunityMatchResult['status'];
  let statusLabel: string;
  if (academicCheck.academicEligible && skillPercent >= 50) {
    status = 'eligible';
    statusLabel = 'Eligible Fit';
  } else if (academicCheck.academicEligible || skillPercent >= 50) {
    status = 'partial';
    statusLabel = 'Partial Match';
  } else {
    status = 'check_requirements';
    statusLabel = 'Check Requirements';
  }

  return {
    status,
    statusLabel,
    matchPercent,
    matchedSkills: gap.completedSkills,
    demonstratedMatchedSkills,
    missingSkills: gap.missingSkills,
    academicEligible: academicCheck.academicEligible,
    qualificationNotes: academicCheck.note,
    missingRequirements,
  };
}

// ---------------------------------------------------------------------------
// 5. Personalized Next-Action System
// ---------------------------------------------------------------------------

export function computePersonalizedNextAction(params: {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  readinessEvidence: CareerReadinessEvidence | null;
  roadmap: LearningRoadmap | null;
  completedTaskIds: string[];
  projects: CareerProject[];
  projectStatuses: Record<string, ProjectStatus>;
  projectEvidence: Record<string, ProjectEvidence>;
  weeklyGoals: WeeklyGoal[];
  opportunities: Opportunity[];
  opportunityStatuses: Record<string, OpportunityTrackingStatus>;
}): PersonalizedNextAction {
  const {
    profile,
    activeCareer,
    readinessEvidence,
    roadmap,
    completedTaskIds,
    projects,
    projectStatuses,
    projectEvidence,
    weeklyGoals,
    opportunities,
    opportunityStatuses,
  } = params;

  const timeline = getAcademicTimelineContext(
    profile.year,
    profile.semester,
    profile.educationLevel
  );
  const semesterLabel = `${profile.year} · ${timeline.semesterLabel}`;

  // 1. No active target career selected yet
  if (!activeCareer) {
    return {
      id: 'next-discover-careers',
      priorityTag: 'Career Discovery',
      title: `Discover 3 ${profile.branch || 'engineering'} career paths for ${timeline.semesterLabel}`,
      description:
        'Generate AI-recommended career targets matched to your coursework, current skills, and long-term goal.',
      rationale: `You are in ${semesterLabel} (${timeline.phaseTitle}) with ${profile.skills.length} skills saved. Picking a target career unlocks your transparent skill-gap and roadmap plan.`,
      targetView: 'careers',
      ctaLabel: 'Discover Career Paths',
    };
  }

  // 2. Completed project missing work evidence
  const completedWithoutEvidence = projects.find((project) => {
    const isCompleted = projectStatuses[project.id] === 'completed';
    const ev = projectEvidence[project.id];
    const hasEvidence = Boolean(
      ev && (ev.repoUrl || ev.demoUrl || ev.notes.trim().length > 0)
    );
    return isCompleted && !hasEvidence;
  });
  if (completedWithoutEvidence) {
    return {
      id: `next-evidence-${completedWithoutEvidence.id}`,
      priorityTag: 'Portfolio Proof',
      title: `Attach GitHub or reflection evidence to "${completedWithoutEvidence.title}"`,
      description:
        'Save a repository link or build reflection notes and generate resume-ready portfolio bullets.',
      rationale: `You marked "${completedWithoutEvidence.title}" as completed. Adding concrete work evidence turns it into a portfolio-ready case study for ${activeCareer.title}.`,
      targetView: 'projects',
      ctaLabel: 'Add Project Evidence',
    };
  }

  // 3. No roadmap or stale roadmap for active career
  if (!roadmap || isCareerPlanStale(roadmap.careerTitle, activeCareer.title)) {
    const topMissing = readinessEvidence?.missingSkills.slice(0, 2) ?? [];
    const gapText =
      topMissing.length > 0
        ? `focusing on ${topMissing.join(' & ')}`
        : `for ${activeCareer.title}`;
    return {
      id: 'next-generate-roadmap',
      priorityTag: 'Semester Roadmap',
      title: `Generate your 12-week ${activeCareer.title} roadmap`,
      description: `Turn your ${timeline.semesterLabel} schedule (${timeline.recommendedWeeklyHours}h/week pace) into weekly milestones ${gapText}.`,
      rationale: `Your readiness for ${activeCareer.title} is ${readinessEvidence?.transparentScorePercent ?? 0}%. A structured 12-week roadmap breaks missing skills into achievable daily tasks.`,
      targetView: 'roadmap',
      ctaLabel: 'Build 12-Week Roadmap',
    };
  }

  // 4. Next uncompleted daily task in active roadmap
  const completedSet = new Set(completedTaskIds);
  for (const week of roadmap.weeks) {
    if (!week || !Array.isArray(week.dailyTasks)) continue;
    for (const task of week.dailyTasks) {
      if (task && task.id && !completedSet.has(task.id)) {
        return {
          id: `next-task-${task.id}`,
          priorityTag: `Week ${week.weekNumber} Task`,
          title: `${task.dayLabel}: ${task.task}`,
          description: `Week ${week.weekNumber} (${week.title}) · Estimated ${task.durationMinutes} minutes.`,
          rationale: `Fits your ${semesterLabel} cadence (${timeline.recommendedWeeklyHours}h/wk) and directly advances "${week.focusOutcome || activeCareer.title}".`,
          targetView: 'roadmap',
          ctaLabel: 'Open Roadmap Task',
        };
      }
    }
  }

  // 5. Turn studied / missing skills into project-demonstrated evidence
  const unfinishedProject = projects.find(
    (p) => projectStatuses[p.id] !== 'completed'
  );
  if (projects.length === 0) {
    return {
      id: 'next-generate-projects',
      priorityTag: 'Skill Evidence',
      title: `Generate 5 portfolio projects for ${activeCareer.title}`,
      description:
        'Move skills from studied to project-demonstrated by building practical Beginner, Intermediate, and Advanced projects.',
      rationale: `You have ${readinessEvidence?.studiedCount ?? 0} studied skills and ${readinessEvidence?.demonstratedCount ?? 0} project-verified skills. Completing a project directly boosts Career Readiness.`,
      targetView: 'projects',
      ctaLabel: 'Open Project Builder',
    };
  }
  if (
    unfinishedProject &&
    (readinessEvidence?.demonstratedCount ?? 0) < (readinessEvidence?.totalRequired ?? 1)
  ) {
    return {
      id: `next-project-${unfinishedProject.id}`,
      priorityTag: 'Skill Evidence',
      title: `Advance "${unfinishedProject.title}" (${unfinishedProject.level})`,
      description: `Applies ${unfinishedProject.skillsApplied.slice(0, 3).join(', ')} (~${unfinishedProject.estimatedHours} hrs).`,
      rationale: `Completing this project provides verifiable proof for ${activeCareer.title} and raises your project-verified readiness (${readinessEvidence?.evidenceVerifiedPercent ?? 0}%).`,
      targetView: 'projects',
      ctaLabel: 'Continue Project',
    };
  }

  // 6. Pending weekly goal
  const pendingGoal = weeklyGoals.find((g) => !g.completed);
  if (pendingGoal) {
    return {
      id: `next-goal-${pendingGoal.id}`,
      priorityTag: 'Weekly Focus',
      title: pendingGoal.title,
      description: `Scheduled ${pendingGoal.targetHours}h target for ${pendingGoal.semesterContext || semesterLabel}.`,
      rationale: `Finishing this goal builds momentum in ${timeline.phaseTitle} without overloading your ${timeline.semesterLabel} classes.`,
      targetView: 'dashboard',
      ctaLabel: 'Check Weekly Goals',
    };
  }

  // 7. Eligible verified untracked opportunity
  const demonstratedSkills = readinessEvidence?.demonstratedSkills ?? [];
  const bestUntracked = opportunities
    .filter(
      (opp) =>
        opp.verification === 'verified' &&
        (!opportunityStatuses[opp.id] || opportunityStatuses[opp.id] === 'none')
    )
    .map((opp) => ({
      opp,
      match: evaluateOpportunityMatch(opp, profile, demonstratedSkills),
    }))
    .filter((entry) => entry.match.status === 'eligible')
    .sort((a, b) => b.match.matchPercent - a.match.matchPercent)[0];

  if (bestUntracked) {
    return {
      id: `next-opp-${bestUntracked.opp.id}`,
      priorityTag: 'Matched Opportunity',
      title: `Review ${bestUntracked.opp.title} (${bestUntracked.match.matchPercent}% fit)`,
      description: `${bestUntracked.opp.category} · ${bestUntracked.opp.deadlineLabel} · ${bestUntracked.opp.organization}`,
      rationale: bestUntracked.match.qualificationNotes,
      targetView: 'opportunities',
      ctaLabel: 'View Opportunities',
    };
  }

  return {
    id: 'next-agent-checkin',
    priorityTag: 'Career Strategy',
    title: `Plan your next ${timeline.semesterLabel} milestone with PathPilot AI Agent`,
    description: `Review interview prep, open-source targets, or stretch goals for ${activeCareer.title}.`,
    rationale: `Your roadmap tasks and weekly goals are on track (${readinessEvidence?.transparentScorePercent ?? 0}% readiness). Use the AI Career Agent for tailored strategy.`,
    targetView: 'agent',
    ctaLabel: 'Open AI Career Agent',
  };
}
