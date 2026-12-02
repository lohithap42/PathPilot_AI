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

export type OpportunityCategory =
  | 'Hackathon'
  | 'Internship'
  | 'Certification'
  | 'Scholarship';

export type OpportunityVerification = 'verified' | 'sample';
export type OpportunityTrackingStatus = 'none' | 'saved' | 'applied' | 'completed';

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
}

export interface WeeklyGoal {
  id: string;
  title: string;
  targetHours: number;
  completed: boolean;
  createdAt: string;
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
  weeklyGoals: WeeklyGoal[];
  opportunityStatuses: Record<string, OpportunityTrackingStatus>;
  customOpportunities: Opportunity[];
  chatMessages: ChatMessage[];
}
