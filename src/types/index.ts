export type ThemeMode = 'light' | 'dark';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
}

export type AppView =
  | 'dashboard'
  | 'careers'
  | 'skills'
  | 'roadmap'
  | 'projects'
  | 'opportunities'
  | 'agent';

export type EducationLevel =
  | 'Undergraduate (Bachelor)'
  | 'Diploma / Associate'
  | 'Postgraduate (Master)'
  | 'High School / Pre-University';

export interface StudentProfile {
  name: string;
  educationLevel: EducationLevel;
  degree: string;
  branch: string;
  year: string;
  semester?: string;
  interests: string[];
  skills: string[];
  careerGoal: string;
  updatedAt: string;
}

export interface CareerPath {
  id: string;
  title: string;
  tagline: string;
  matchReason: string;
  dayInTheLife: string;
  entryRoles: string[];
  requiredSkills: string[];
  growthOutlook: string;
  typicalTimeline: string;
}

export interface SkillGapResult {
  completedSkills: string[];
  missingSkills: string[];
  readinessPercent: number;
  totalRequired: number;
}

export interface SkillEvidenceItem {
  skill: string;
  evidenceType: 'demonstrated' | 'studied';
  projectTitles: string[];
}

export interface MissingSkillGuidance {
  skill: string;
  actionTip: string;
  sourceHint: string;
}

export interface CareerReadinessEvidence {
  studiedSkills: string[];
  demonstratedSkills: string[];
  skillEvidence: SkillEvidenceItem[];
  missingSkills: string[];
  missingSkillGuidance: MissingSkillGuidance[];
  totalRequired: number;
  studiedCount: number;
  demonstratedCount: number;
  missingCount: number;
  skillCoveragePercent: number;
  evidenceVerifiedPercent: number;
  transparentScorePercent: number;
  formulaSummary: string;
}

export interface DailyTask {
  id: string;
  dayLabel: string;
  task: string;
  durationMinutes: number;
}

export interface RoadmapWeek {
  weekNumber: number;
  title: string;
  focusOutcome: string;
  topics: string[];
  dailyTasks: DailyTask[];
}

export interface LearningRoadmap {
  careerTitle: string;
  overview: string;
  estimatedWeeks: number;
  generatedAt: string;
  weeks: RoadmapWeek[];
}

export type ProjectDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type ProjectStatus = 'not_started' | 'in_progress' | 'completed';

export interface CareerProject {
  id: string;
  title: string;
  level: ProjectDifficulty;
  summary: string;
  skillsApplied: string[];
  deliverables: string[];
  estimatedHours: number;
  whyItMatters: string;
}

export interface ProjectEvidence {
  repoUrl?: string;
  demoUrl?: string;
  notes: string;
  updatedAt: string;
}

export interface PortfolioProjectDescription {
  headline: string;
  summaryParagraph: string;
  resumeBullets: string[];
  matchedCareerSkills: string[];
  markdownBlock: string;
}

export type OpportunityCategory =
  | 'Hackathon'
  | 'Internship'
  | 'Certification'
  | 'Scholarship';

export type OpportunityVerification = 'verified' | 'sample';
export type OpportunityTrackingStatus = 'none' | 'saved' | 'applied' | 'completed';
export type OpportunityMatchStatus = 'eligible' | 'partial' | 'check_requirements';

export interface Opportunity {
  id: string;
  title: string;
  organization: string;
  category: OpportunityCategory;
  verification: OpportunityVerification;
  verificationNote: string;
  deadlineLabel: string;
  eligibility: string;
  description: string;
  url?: string;
  tags: string[];
  isCustom?: boolean;
  requiredSkills?: string[];
  eligibleYears?: string[];
  eligibleLevels?: EducationLevel[];
  preferredBranches?: string[];
}

export interface OpportunityMatchResult {
  status: OpportunityMatchStatus;
  statusLabel: string;
  matchPercent: number;
  matchedSkills: string[];
  demonstratedMatchedSkills: string[];
  missingSkills: string[];
  academicEligible: boolean;
  qualificationNotes: string;
  missingRequirements: string[];
}

export interface WeeklyGoal {
  id: string;
  title: string;
  targetHours: number;
  completed: boolean;
  createdAt: string;
  semesterContext?: string;
}

export interface AcademicTimelineContext {
  semesterLabel: string;
  semesterNumber: number;
  phaseTitle: string;
  academicFocus: string;
  recommendedWeeklyHours: number;
}

export interface PersonalizedNextAction {
  id: string;
  priorityTag: string;
  title: string;
  description: string;
  rationale: string;
  targetView: AppView;
  ctaLabel: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface PathPilotState {
  profile: StudentProfile | null;
  discoveredCareers: CareerPath[];
  selectedCareerId: string | null;
  roadmap: LearningRoadmap | null;
  completedTaskIds: string[];
  projects: CareerProject[];
  projectsCareerTitle: string | null;
  projectStatuses: Record<string, ProjectStatus>;
  projectEvidence: Record<string, ProjectEvidence>;
  weeklyGoals: WeeklyGoal[];
  opportunityStatuses: Record<string, OpportunityTrackingStatus>;
  customOpportunities: Opportunity[];
  chatMessages: ChatMessage[];
}
