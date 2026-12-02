import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Compass,
  FolderGit2,
  Map,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import type {
  AppView,
  CareerPath,
  SkillGapResult,
  StudentProfile,
  WeeklyGoal,
} from '../types';
import type { DashboardProgressSummary } from '../utils/careerLogic';

interface DashboardViewProps {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  progress: DashboardProgressSummary;
  weeklyGoals: WeeklyGoal[];
  savedOpportunitiesCount: number;
  onToggleWeeklyGoal: (id: string) => void;
  onAddWeeklyGoal: (title: string, targetHours: number) => void;
  onDeleteWeeklyGoal: (id: string) => void;
  onNavigate: (view: AppView) => void;
}

export function DashboardView({
  profile,
  activeCareer,
  skillGap,
  progress,
  weeklyGoals,
  savedOpportunitiesCount,
  onToggleWeeklyGoal,
  onAddWeeklyGoal,
  onDeleteWeeklyGoal,
  onNavigate,
}: DashboardViewProps) {
  const [goalTitle, setGoalTitle] = useState('');
  const [goalHours, setGoalHours] = useState('2');
  const [goalError, setGoalError] = useState('');

  const handleAddGoal = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = goalTitle.trim();
    if (!trimmed) {
      setGoalError('Enter a specific goal for this week.');
      return;
    }
    const parsedHours = Math.max(1, Math.min(40, Number(goalHours) || 2));
    onAddWeeklyGoal(trimmed, parsedHours);
    setGoalTitle('');
    setGoalHours('2');
    setGoalError('');
  };

  // SVG Donut math
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    circumference - (progress.overallProgressPercent / 100) * circumference;

  const readinessValue = skillGap?.readinessPercent ?? 0;

  return (
    <div className="space-y-6">
      {/* Hero / Student Snapshot Banner */}
      <section className="rounded-xl bg-gradient-to-br from-[#131C35] via-[#11182C] to-[#1A1436] border border-slate-800/90 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-violet-300">
              {profile.educationLevel} · {profile.degree} {profile.branch}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-50">
              Welcome back, {(typeof profile.name === 'string' ? profile.name : 'Student').trim().split(' ')[0] || 'Student'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Goal: {profile.careerGoal}
            </p>
            <p className="text-xs text-slate-400">
              Current skills ({(Array.isArray(profile.skills) ? profile.skills : []).length}): {(Array.isArray(profile.skills) ? profile.skills : []).join(' · ')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {!activeCareer ? (
              <button
                type="button"
                onClick={() => onNavigate('careers')}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>Discover 3 AI Career Paths</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('roadmap')}
                className="px-4 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Map className="w-4 h-4" aria-hidden="true" />
                <span>Open Learning Roadmap</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="px-4 py-2.5 text-sm font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Bot className="w-4 h-4 text-violet-300" aria-hidden="true" />
              <span>Ask AI Agent</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section aria-label="Progress metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#11182C] border border-slate-800/90 p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Overall Journey</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-50">
            {progress.overallProgressPercent}%
          </p>
          <p className="text-xs text-slate-400">
            Combined skills, roadmap &amp; goals
          </p>
        </div>

        <div className="rounded-xl bg-[#11182C] border border-slate-800/90 p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Skill Readiness</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-50">
            {activeCareer ? `${readinessValue}%` : '—'}
          </p>
          <p className="text-xs text-slate-400 truncate">
            {activeCareer
              ? `${skillGap?.completedSkills.length ?? 0} of ${skillGap?.totalRequired ?? 0} core skills`
              : 'Select a target career first'}
          </p>
        </div>

        <div className="rounded-xl bg-[#11182C] border border-slate-800/90 p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Roadmap Tasks</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-50">
            {progress.completedRoadmapTasks} / {progress.totalRoadmapTasks}
          </p>
          <p className="text-xs text-slate-400">
            {progress.totalRoadmapTasks > 0
              ? `${progress.roadmapPercent}% daily tasks done`
              : 'Generate roadmap to track tasks'}
          </p>
        </div>

        <div className="rounded-xl bg-[#11182C] border border-slate-800/90 p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-400">Projects &amp; Saved</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-50">
            {progress.projectsInProgressOrDone} · {savedOpportunitiesCount}
          </p>
          <p className="text-xs text-slate-400">
            Active projects · tracked opportunities
          </p>
        </div>
      </section>

      {/* Main Split: Chart & Active Career + Weekly Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 5 cols: Progress Breakdown & Active Career */}
        <section className="lg:col-span-5 rounded-xl bg-[#11182C] border border-slate-800/90 p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-100">
                Readiness &amp; Progress Breakdown
              </h2>
              <span className="text-xs font-mono tabular-nums text-violet-300">
                {progress.weeklyGoalsPercent}% weekly
              </span>
            </div>

            <div className="flex items-center gap-6 py-2">
              <div className="relative w-28 h-28 shrink-0">
                <svg
                  viewBox="0 0 112 112"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label={`Overall progress ${progress.overallProgressPercent}%`}
                >
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke="rgba(148, 163, 184, 0.14)"
                    strokeWidth="10"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-all duration-300"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-bold font-mono tabular-nums text-slate-50">
                    {progress.overallProgressPercent}%
                  </span>
                  <span className="text-[11px] text-slate-400">Ready</span>
                </div>
              </div>

              <div className="flex-1 space-y-3">
                <ProgressBarRow
                  label="Skill Match"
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
                  colorClass="bg-indigo-400"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">
                Active Target Career
              </span>
              <button
                type="button"
                onClick={() => onNavigate('careers')}
                className="text-xs font-medium text-violet-300 hover:text-violet-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{activeCareer ? 'Change' : 'Explore'}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {activeCareer ? (
              <div className="space-y-1">
                <p className="text-base font-semibold text-slate-100">
                  {activeCareer.title}
                </p>
                <p className="text-xs text-slate-400 line-clamp-2">
                  {activeCareer.tagline}
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-400">
                Run AI Career Discovery to compare 3 personalized paths and unlock your skill gap breakdown.
              </p>
            )}
          </div>
        </section>

        {/* Right 7 cols: Weekly Goals Tracker */}
        <section className="lg:col-span-7 rounded-xl bg-[#11182C] border border-slate-800/90 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
                  <Target className="w-4 h-4 text-violet-400" aria-hidden="true" />
                  <span>Weekly Goals Tracker</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Set focused study targets for this week and check them off as you finish.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-300 shrink-0">
                {progress.completedWeeklyGoals} / {progress.totalWeeklyGoals} done
              </span>
            </div>

            <form onSubmit={handleAddGoal} className="flex flex-col sm:flex-row gap-2">
              <label htmlFor="new-weekly-goal" className="sr-only">
                New weekly goal
              </label>
              <input
                id="new-weekly-goal"
                type="text"
                value={goalTitle}
                onChange={(e) => {
                  setGoalTitle(e.target.value);
                  setGoalError('');
                }}
                placeholder="Add a weekly goal (e.g., Build portfolio navbar in React)"
                className="flex-1 px-3.5 py-2 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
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
                  className="w-20 px-3 py-2 text-sm font-mono tabular-nums bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-violet-500"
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
            {goalError && <p className="text-xs text-rose-400">{goalError}</p>}

            <div className="divide-y divide-slate-800/80">
              {weeklyGoals.length === 0 ? (
                <p className="py-6 text-sm text-slate-400 text-center">
                  No weekly goals yet. Add one above to track your study hours.
                </p>
              ) : (
                weeklyGoals.map((goal) => (
                  <div
                    key={goal.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleWeeklyGoal(goal.id)}
                      aria-pressed={goal.completed}
                      className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer group"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          goal.completed
                            ? 'bg-emerald-600 border-emerald-500 text-white'
                            : 'bg-[#0B1120] border-slate-600 group-hover:border-violet-400'
                        }`}
                      >
                        {goal.completed && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      </span>
                      <span
                        className={`text-sm truncate ${
                          goal.completed
                            ? 'line-through text-slate-500'
                            : 'text-slate-200'
                        }`}
                      >
                        {goal.title}
                      </span>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {goal.targetHours}h
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteWeeklyGoal(goal.id)}
                        aria-label={`Delete goal '${goal.title}'`}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-md hover:bg-slate-800/70 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              Jump directly to build your portfolio or track student deadlines:
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700 rounded-lg border border-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FolderGit2 className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
                <span>Project Builder</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('opportunities')}
                className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700 rounded-lg border border-slate-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
}

function ProgressBarRow({
  label,
  percent,
  colorClass,
}: {
  label: string;
  percent: number;
  colorClass: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono tabular-nums text-slate-300">{percent}%</span>
      </div>
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
          style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
        />
      </div>
    </div>
  );
}
