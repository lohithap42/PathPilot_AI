import { memo, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Calendar,
  Check,
  Compass,
  FolderGit2,
  Map,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import type {
  AppView,
  CareerPath,
  CareerReadinessEvidence,
  PersonalizedNextAction,
  SkillGapResult,
  StudentProfile,
  WeeklyGoal,
} from '../types';
import {
  getAcademicTimelineContext,
  type DashboardProgressSummary,
} from '../utils/careerLogic';

interface DashboardViewProps {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  readinessEvidence: CareerReadinessEvidence | null;
  nextAction: PersonalizedNextAction | null;
  progress: DashboardProgressSummary;
  weeklyGoals: WeeklyGoal[];
  savedOpportunitiesCount: number;
  onToggleWeeklyGoal: (id: string) => void;
  onAddWeeklyGoal: (title: string, targetHours: number) => void;
  onGenerateSemesterGoals: () => void;
  onDeleteWeeklyGoal: (id: string) => void;
  onNavigate: (view: AppView) => void;
}

const DONUT_RADIUS = 44;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

export const DashboardView = memo(function DashboardView({
  profile,
  activeCareer,
  skillGap,
  readinessEvidence,
  nextAction,
  progress,
  weeklyGoals,
  savedOpportunitiesCount,
  onToggleWeeklyGoal,
  onAddWeeklyGoal,
  onGenerateSemesterGoals,
  onDeleteWeeklyGoal,
  onNavigate,
}: DashboardViewProps) {
  const [goalTitle, setGoalTitle] = useState('');
  const [goalHours, setGoalHours] = useState('2');
  const [goalError, setGoalError] = useState('');
  const [goalAnnouncement, setGoalAnnouncement] = useState('');
  const goalInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddGoal = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = goalTitle.trim();
    if (!trimmed) {
      setGoalError('Enter a specific goal for this week.');
      goalInputRef.current?.focus();
      return;
    }
    const parsedHours = Math.max(1, Math.min(40, Number(goalHours) || 2));
    onAddWeeklyGoal(trimmed, parsedHours);
    setGoalTitle('');
    setGoalHours('2');
    setGoalError('');
    setGoalAnnouncement(`Added weekly goal: ${trimmed}`);
  };

  const dashOffset =
    DONUT_CIRCUMFERENCE -
    (progress.overallProgressPercent / 100) * DONUT_CIRCUMFERENCE;

  const readinessValue =
    readinessEvidence?.transparentScorePercent ??
    skillGap?.readinessPercent ??
    0;

  const timeline = useMemo(
    () =>
      getAcademicTimelineContext(
        profile.year,
        profile.semester,
        profile.educationLevel
      ),
    [profile.year, profile.semester, profile.educationLevel]
  );

  const firstName = useMemo(
    () =>
      (typeof profile.name === 'string' ? profile.name : 'Student')
        .trim()
        .split(' ')[0] || 'Student',
    [profile.name]
  );

  const safeSkills = useMemo(
    () => (Array.isArray(profile.skills) ? profile.skills : []),
    [profile.skills]
  );

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {goalAnnouncement}
      </div>

      {/* Hero / Student Snapshot Banner */}
      <section aria-label="Student profile summary" className="rounded-xl pp-hero border p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-violet-700 dark:text-violet-300 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                {profile.educationLevel} · {profile.degree} {profile.branch}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-200">
                <Calendar className="w-3.5 h-3.5 text-violet-700 dark:text-violet-300" aria-hidden="true" />
                <span>
                  {profile.year} · {timeline.semesterLabel}
                </span>
              </span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight pp-text-primary">
              Welcome back, {firstName}
            </h1>
            <p className="text-sm pp-text-secondary leading-relaxed">
              Goal: {profile.careerGoal}
            </p>
            <p className="text-xs pp-text-secondary">
              <span className="font-medium text-violet-700 dark:text-violet-300">
                {timeline.phaseTitle}:
              </span>{' '}
              {timeline.academicFocus} ({timeline.recommendedWeeklyHours}h/wk pace)
            </p>
            <p className="text-xs pp-text-muted">
              Current skills ({safeSkills.length}): {safeSkills.join(' · ')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {!activeCareer ? (
              <button
                type="button"
                onClick={() => onNavigate('careers')}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-xs"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>Discover 3 AI Career Paths</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('roadmap')}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-xs"
              >
                <Map className="w-4 h-4" aria-hidden="true" />
                <span>Open Learning Roadmap</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="px-4 py-2.5 text-sm font-medium border pp-btn-secondary rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Bot className="w-4 h-4 text-violet-700 dark:text-violet-300" aria-hidden="true" />
              <span>Ask AI Agent</span>
            </button>
          </div>
        </div>
      </section>

      {/* Personalized Next-Action Recommendation */}
      {nextAction && (
        <section
          aria-labelledby="next-action-heading"
          className="rounded-xl pp-surface border border-violet-500/35 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs"
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-violet-300">
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Recommended Next Action · {nextAction.priorityTag}</span>
            </div>
            <h2
              id="next-action-heading"
              className="text-base font-semibold pp-text-primary"
            >
              {nextAction.title}
            </h2>
            <p className="text-sm pp-text-secondary">{nextAction.description}</p>
            <p className="text-xs pp-text-muted">{nextAction.rationale}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(nextAction.targetView)}
            className="self-start md:self-auto px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{nextAction.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* 4-Column KPI Strip */}
      <section aria-label="Progress metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl pp-surface border p-5 space-y-1.5 shadow-xs">
          <p className="text-xs font-medium pp-text-muted">Overall Journey</p>
          <p className="text-2xl font-bold font-mono tabular-nums pp-text-primary">
            {progress.overallProgressPercent}%
          </p>
          <p className="text-xs pp-text-muted">
            40% readiness · 35% roadmap · 25% goals &amp; projects
          </p>
        </div>

        <div className="rounded-xl pp-surface border p-5 space-y-1.5 shadow-xs">
          <p className="text-xs font-medium pp-text-muted">Career Readiness</p>
          <p className="text-2xl font-bold font-mono tabular-nums pp-text-primary">
            {activeCareer ? `${readinessValue}%` : '—'}
          </p>
          <p className="text-xs pp-text-muted truncate">
            {activeCareer && readinessEvidence
              ? `${readinessEvidence.demonstratedCount} verified · ${readinessEvidence.studiedCount} studied of ${readinessEvidence.totalRequired}`
              : 'Select a target career first'}
          </p>
        </div>

        <div className="rounded-xl pp-surface border p-5 space-y-1.5 shadow-xs">
          <p className="text-xs font-medium pp-text-muted">Roadmap Tasks</p>
          <p className="text-2xl font-bold font-mono tabular-nums pp-text-primary">
            {progress.completedRoadmapTasks} / {progress.totalRoadmapTasks}
          </p>
          <p className="text-xs pp-text-muted">
            {progress.totalRoadmapTasks > 0
              ? `${progress.roadmapPercent}% daily tasks done`
              : 'Generate roadmap to track tasks'}
          </p>
        </div>

        <div className="rounded-xl pp-surface border p-5 space-y-1.5 shadow-xs">
          <p className="text-xs font-medium pp-text-muted">Projects &amp; Saved</p>
          <p className="text-2xl font-bold font-mono tabular-nums pp-text-primary">
            {progress.projectsInProgressOrDone} · {savedOpportunitiesCount}
          </p>
          <p className="text-xs pp-text-muted">
            Active projects · tracked opportunities
          </p>
        </div>
      </section>

      {/* Main Split: Chart & Active Career + Weekly Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 5 cols: Progress Breakdown & Active Career */}
        <section aria-labelledby="breakdown-heading" className="lg:col-span-5 rounded-xl pp-surface border p-6 flex flex-col justify-between space-y-6 shadow-xs">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="breakdown-heading" className="text-base font-semibold pp-text-primary">
                Readiness &amp; Progress Breakdown
              </h2>
              <span className="text-xs font-mono tabular-nums text-violet-700 dark:text-violet-300">
                {progress.weeklyGoalsPercent}% weekly
              </span>
            </div>

            <div className="flex items-center gap-6 py-2">
              <div
                className="relative w-28 h-28 shrink-0"
                role="progressbar"
                aria-label="Overall career readiness progress"
                aria-valuenow={progress.overallProgressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <svg
                  viewBox="0 0 112 112"
                  className="w-full h-full -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="56"
                    cy="56"
                    r={DONUT_RADIUS}
                    fill="none"
                    stroke="var(--pp-track)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={DONUT_RADIUS}
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={DONUT_CIRCUMFERENCE}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-300"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
                  <span className="text-xl font-bold font-mono tabular-nums pp-text-primary">
                    {progress.overallProgressPercent}%
                  </span>
                  <span className="text-[11px] pp-text-muted">Ready</span>
                </div>
              </div>

              <div className="flex-1 space-y-3">
                <ProgressBarRow
                  label="Career Readiness"
                  percent={readinessValue}
                  colorClass="bg-emerald-500"
                />
                <ProgressBarRow
                  label="Roadmap Tasks"
                  percent={progress.roadmapPercent}
                  colorClass="bg-violet-500"
                />
                <ProgressBarRow
                  label="Weekly Goals"
                  percent={progress.weeklyGoalsPercent}
                  colorClass="bg-indigo-500 dark:bg-indigo-400"
                />
              </div>
            </div>

            <p className="text-xs pp-text-muted leading-relaxed">
              {readinessEvidence
                ? `${readinessEvidence.formulaSummary} Skill coverage: ${readinessEvidence.skillCoveragePercent}%; project-verified: ${readinessEvidence.evidenceVerifiedPercent}%.`
                : 'Select a target career to see how studied skills vs completed projects drive your readiness score.'}
            </p>
          </div>

          <div className="pt-4 border-t pp-divider space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium pp-text-muted">
                Active Target Career
              </span>
              <button
                type="button"
                onClick={() => onNavigate('careers')}
                className="px-2 py-1 -my-1 -mr-2 text-xs font-medium text-violet-700 dark:text-violet-300 hover:underline rounded-md inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{activeCareer ? 'Change' : 'Explore'}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {activeCareer ? (
              <div className="space-y-1">
                <p className="text-base font-semibold pp-text-primary">
                  {activeCareer.title}
                </p>
                <p className="text-xs pp-text-muted line-clamp-2">
                  {activeCareer.tagline}
                </p>
              </div>
            ) : (
              <p className="text-sm pp-text-muted">
                Run AI Career Discovery to compare 3 personalized paths and unlock your skill gap breakdown.
              </p>
            )}
          </div>
        </section>

        {/* Right 7 cols: Weekly Goals Tracker */}
        <section aria-labelledby="weekly-goals-heading" className="lg:col-span-7 rounded-xl pp-surface border p-6 flex flex-col justify-between space-y-5 shadow-xs">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="weekly-goals-heading" className="text-base font-semibold pp-text-primary flex items-center gap-2">
                  <Target className="w-4 h-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                  <span>Weekly Goals Tracker</span>
                </h2>
                <p className="text-xs pp-text-muted mt-0.5">
                  Realistic {timeline.semesterLabel} targets (~{timeline.recommendedWeeklyHours}h/week alongside classes).
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onGenerateSemesterGoals();
                    setGoalAnnouncement(
                      `Generated realistic weekly goals for ${profile.year} ${timeline.semesterLabel}.`
                    );
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-violet-700 dark:text-violet-200 bg-violet-500/12 dark:bg-violet-500/15 hover:bg-violet-500/22 border border-violet-500/35 rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Generate Semester Goals</span>
                </button>
                <span className="text-xs font-mono tabular-nums pp-text-secondary shrink-0">
                  {progress.completedWeeklyGoals} / {progress.totalWeeklyGoals} done
                </span>
              </div>
            </div>

            <form onSubmit={handleAddGoal} noValidate className="flex flex-col sm:flex-row gap-2">
              <label htmlFor="new-weekly-goal" className="sr-only">
                New weekly goal (required)
              </label>
              <input
                ref={goalInputRef}
                id="new-weekly-goal"
                type="text"
                required
                aria-required="true"
                aria-invalid={Boolean(goalError)}
                aria-describedby={goalError ? 'weekly-goal-error' : undefined}
                value={goalTitle}
                onChange={(e) => {
                  setGoalTitle(e.target.value);
                  if (goalError) setGoalError('');
                }}
                placeholder="Add a weekly goal (e.g., Build portfolio navbar in React)"
                className="flex-1 px-3.5 py-2 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
              />
              <div className="flex gap-2">
                <label htmlFor="new-goal-hours" className="sr-only">
                  Target hours
                </label>
                <input
                  id="new-goal-hours"
                  type="number"
                  min={1}
                  max={40}
                  value={goalHours}
                  onChange={(e) => setGoalHours(e.target.value)}
                  className="w-20 px-3 py-2 text-sm font-mono tabular-nums border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
                  title="Target hours"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add Goal</span>
                </button>
              </div>
            </form>
            {goalError && (
              <p id="weekly-goal-error" role="alert" className="text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{goalError}</span>
              </p>
            )}

            <div className="divide-y pp-divider">
              {weeklyGoals.length === 0 ? (
                <p className="py-6 text-sm pp-text-muted text-center">
                  No weekly goals yet. Add one above or generate semester goals to track your study hours.
                </p>
              ) : (
                weeklyGoals.map((goal) => (
                  <WeeklyGoalRow
                    key={goal.id}
                    goal={goal}
                    onToggle={(id) => {
                      onToggleWeeklyGoal(id);
                      setGoalAnnouncement(
                        `${goal.completed ? 'Marked incomplete' : 'Marked complete'}: ${goal.title}`
                      );
                    }}
                    onDelete={(id) => {
                      onDeleteWeeklyGoal(id);
                      setGoalAnnouncement(`Removed weekly goal: ${goal.title}`);
                    }}
                  />
                ))
              )}
            </div>
          </div>

          <div className="pt-4 border-t pp-divider flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs pp-text-muted">
              Jump directly to build your portfolio or track student deadlines:
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border pp-btn-secondary inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FolderGit2 className="w-3.5 h-3.5 text-violet-700 dark:text-violet-300" aria-hidden="true" />
                <span>Project Builder</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('opportunities')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border pp-btn-secondary inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>Opportunities</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
});

const WeeklyGoalRow = memo(function WeeklyGoalRow({
  goal,
  onToggle,
  onDelete,
}: {
  goal: WeeklyGoal;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="py-3 flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => onToggle(goal.id)}
        aria-pressed={goal.completed}
        aria-label={`${goal.completed ? 'Mark incomplete' : 'Mark complete'}: ${goal.title} (${goal.targetHours} ${goal.targetHours === 1 ? 'hour' : 'hours'})`}
        className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer group py-0.5"
      >
        <span
          aria-hidden="true"
          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
            goal.completed
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : 'pp-surface-inset group-hover:border-violet-500'
          }`}
        >
          {goal.completed && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
        </span>
        <span
          className={`text-sm truncate ${
            goal.completed ? 'line-through pp-text-muted' : 'pp-text-primary'
          }`}
        >
          {goal.title}
        </span>
      </button>

      <div className="flex items-center gap-3 shrink-0">
        <span className="text-xs font-mono tabular-nums pp-text-muted">
          {goal.targetHours}h
        </span>
        <button
          type="button"
          onClick={() => onDelete(goal.id)}
          aria-label={`Delete goal '${goal.title}'`}
          className="p-2 pp-text-muted hover:text-rose-600 dark:hover:text-rose-300 rounded-md hover:bg-slate-200/60 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
});

const ProgressBarRow = memo(function ProgressBarRow({
  label,
  percent,
  colorClass,
}: {
  label: string;
  percent: number;
  colorClass: string;
}) {
  const clampedPercent = Math.min(100, Math.max(0, percent));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="pp-text-secondary">{label}</span>
        <span className="font-mono tabular-nums pp-text-secondary">{clampedPercent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={clampedPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 rounded-full overflow-hidden"
        style={{ backgroundColor: 'var(--pp-track)' }}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
          style={{ width: `${clampedPercent}%` }}
        />
      </div>
    </div>
  );
});
