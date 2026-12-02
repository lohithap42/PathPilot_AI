import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Map,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {
  CareerPath,
  LearningRoadmap,
  SkillGapResult,
  StudentProfile,
} from '../types';
import { generateRoadmapApi } from '../utils/api';
import {
  formatRoadmapMarkdown,
  isCareerPlanStale,
} from '../utils/careerLogic';

interface RoadmapViewProps {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  roadmap: LearningRoadmap | null;
  completedTaskIds: string[];
  onRoadmapGenerated: (roadmap: LearningRoadmap) => void;
  onToggleTask: (taskId: string) => void;
}

export function RoadmapView({
  profile,
  activeCareer,
  skillGap,
  roadmap,
  completedTaskIds,
  onRoadmapGenerated,
  onToggleTask,
}: RoadmapViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedWeek, setExpandedWeek] = useState<number>(1);
  const [copied, setCopied] = useState(false);

  const targetTitle = activeCareer?.title || profile.careerGoal;
  const missingSkills = skillGap?.missingSkills ?? [];
  const isStale = Boolean(
    roadmap &&
      activeCareer &&
      isCareerPlanStale(roadmap.careerTitle, activeCareer.title)
  );

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await generateRoadmapApi({
        profile,
        careerTitle: targetTitle,
        missingSkills,
      });
      onRoadmapGenerated(result);
      setExpandedWeek(1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate personalized roadmap.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopySummary = async () => {
    if (!roadmap) return;
    const markdown = formatRoadmapMarkdown(roadmap, completedTaskIds);
    try {
      await navigator.clipboard?.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  const handleDownloadMarkdown = () => {
    if (!roadmap) return;
    const markdown = formatRoadmapMarkdown(roadmap, completedTaskIds);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = roadmap.careerTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `pathpilot-roadmap-${slug || 'plan'}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const completedSet = new Set(completedTaskIds);
  const totalTasks = roadmap
    ? roadmap.weeks.reduce((sum, w) => sum + w.dailyTasks.length, 0)
    : 0;
  const completedCount = roadmap
    ? roadmap.weeks.reduce(
        (sum, w) =>
          sum + w.dailyTasks.filter((t) => completedSet.has(t.id)).length,
        0
      )
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            Personalized Learning Roadmap
          </h1>
          <p className="text-sm text-slate-400">
            Weekly milestones, study topics, and daily 30–90 minute tasks tailored for{' '}
            <span className="text-slate-200 font-medium">{targetTitle}</span>.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          {roadmap && (
            <>
              <button
                type="button"
                onClick={handleCopySummary}
                className="px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                )}
                <span>{copied ? 'Copied!' : 'Copy Summary'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                <span>Download .md</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {loading
                ? 'Building Roadmap...'
                : roadmap
                  ? 'Regenerate Roadmap'
                  : 'Generate 12-Week Roadmap'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-950/40 border border-rose-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 text-sm text-rose-200">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            className="px-3.5 py-1.5 text-xs font-medium text-rose-100 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {loading && (
        <div className="space-y-4" aria-busy="true">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-xl bg-[#11182C] border border-slate-800/90 p-6 space-y-3 animate-pulse"
            >
              <div className="h-5 w-1/3 bg-slate-800 rounded" />
              <div className="h-4 w-2/3 bg-slate-800/80 rounded" />
              <div className="h-20 w-full bg-slate-800/50 rounded" />
            </div>
          ))}
        </div>
      )}

      {!loading && !roadmap && !error && (
        <div className="rounded-xl bg-[#11182C] border border-slate-800/90 p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center">
            <Map className="w-6 h-6 text-violet-300" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg font-semibold text-slate-100">
              Generate your step-by-step study plan
            </h2>
            <p className="text-sm text-slate-400">
              Gemini will convert your missing skills and college schedule into 12 structured weekly milestones with weekly goals and achievable daily tasks.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Generate 12-Week Roadmap</span>
          </button>
        </div>
      )}

      {!loading && roadmap && (
        <div className="space-y-5">
          {isStale && activeCareer && (
            <div
              role="status"
              className="rounded-xl bg-amber-950/35 border border-amber-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 text-sm text-amber-100">
                <AlertTriangle
                  className="w-5 h-5 text-amber-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  This roadmap was built for{' '}
                  <strong className="font-semibold">{roadmap.careerTitle}</strong>,
                  while your active target career is{' '}
                  <strong className="font-semibold">{activeCareer.title}</strong>.
                </span>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                className="px-3.5 py-1.5 text-xs font-semibold text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Regenerate for {activeCareer.title}
              </button>
            </div>
          )}

          <section className="rounded-xl bg-[#11182C] border border-slate-800/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-violet-300">
                {roadmap.careerTitle} · {roadmap.estimatedWeeks} Weeks
              </p>
              <p className="text-sm text-slate-200">{roadmap.overview}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-lg font-bold font-mono tabular-nums text-slate-50">
                {completedCount} / {totalTasks}
              </p>
              <p className="text-xs text-slate-400">Daily tasks completed</p>
            </div>
          </section>

          <div className="space-y-4">
            {roadmap.weeks.map((week) => {
              const isExpanded = expandedWeek === week.weekNumber;
              const weekDoneCount = week.dailyTasks.filter((t) =>
                completedSet.has(t.id)
              ).length;

              return (
                <section
                  key={week.weekNumber}
                  className="rounded-xl bg-[#11182C] border border-slate-800/90 overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedWeek(isExpanded ? -1 : week.weekNumber)
                    }
                    className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-800/30 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2.5 text-xs text-violet-300 font-medium">
                        <span>Week {week.weekNumber}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-400">
                          {weekDoneCount}/{week.dailyTasks.length} tasks
                        </span>
                      </div>
                      <h2 className="text-base font-semibold text-slate-100 truncate">
                        {week.title}
                      </h2>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="px-6 pb-6 pt-2 border-t border-slate-800/80 space-y-5">
                      <div className="space-y-2">
                        <p className="text-sm text-slate-300">
                          <span className="font-medium text-slate-100">Weekly Goal:</span>{' '}
                          {week.focusOutcome}
                        </p>
                        <p className="text-xs text-slate-400">
                          <span className="font-medium text-slate-300">Recommended Topics:</span>{' '}
                          {week.topics.join(' · ')}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-slate-300">
                          Achievable Daily Tasks
                        </h3>
                        <ul className="divide-y divide-slate-800/80">
                          {week.dailyTasks.map((task) => {
                            const done = completedSet.has(task.id);
                            return (
                              <li key={task.id} className="py-2.5">
                                <button
                                  type="button"
                                  onClick={() => onToggleTask(task.id)}
                                  aria-pressed={done}
                                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group"
                                >
                                  <div className="flex items-start gap-3 min-w-0">
                                    <span
                                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                        done
                                          ? 'bg-emerald-600 border-emerald-500 text-white'
                                          : 'bg-[#0B1120] border-slate-600 group-hover:border-violet-400'
                                      }`}
                                    >
                                      {done && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                                    </span>
                                    <div className="min-w-0">
                                      <p
                                        className={`text-sm ${
                                          done
                                            ? 'line-through text-slate-500'
                                            : 'text-slate-200'
                                        }`}
                                      >
                                        <span className="font-medium text-violet-300 mr-1.5">
                                          {task.dayLabel}:
                                        </span>
                                        {task.task}
                                      </p>
                                    </div>
                                  </div>

                                  <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-slate-400 shrink-0">
                                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>{task.durationMinutes}m</span>
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
