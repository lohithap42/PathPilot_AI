import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useAbortableAction } from '../hooks/useAbortableAction';
import type {
  CareerPath,
  LearningRoadmap,
  RoadmapWeek,
  SkillGapResult,
  StudentProfile,
} from '../types';
import { generateRoadmapApi } from '../utils/api';
import {
  formatRoadmapMarkdown,
  isCareerPlanStale,
} from '../utils/careerLogic';
import {
  copyTextToClipboard,
  downloadMarkdownFile,
} from '../utils/exportMarkdown';

interface RoadmapViewProps {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  roadmap: LearningRoadmap | null;
  completedTaskIds: string[];
  onRoadmapGenerated: (roadmap: LearningRoadmap) => void;
  onToggleTask: (taskId: string) => void;
}

export const RoadmapView = memo(function RoadmapView({
  profile,
  activeCareer,
  skillGap,
  roadmap,
  completedTaskIds,
  onRoadmapGenerated,
  onToggleTask,
}: RoadmapViewProps) {
  const { loading, error, setError, run } = useAbortableAction();
  const [expandedWeek, setExpandedWeek] = useState<number>(1);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const targetTitle = activeCareer?.title || profile.careerGoal;
  const missingSkills = useMemo(
    () => skillGap?.missingSkills ?? [],
    [skillGap]
  );
  const isStale = Boolean(
    roadmap &&
      activeCareer &&
      isCareerPlanStale(roadmap.careerTitle, activeCareer.title)
  );

  const handleGenerate = useCallback(
    async (forceRefresh: boolean) => {
      const result = await run(
        (signal) =>
          generateRoadmapApi(
            {
              profile,
              careerTitle: targetTitle,
              missingSkills,
            },
            {
              signal,
              useCache: true,
              forceRefresh,
            }
          ),
        'Failed to generate personalized roadmap.'
      );
      if (result) {
        onRoadmapGenerated(result);
        setExpandedWeek(1);
      }
    },
    [profile, targetTitle, missingSkills, onRoadmapGenerated, run]
  );

  const handleCopySummary = useCallback(async () => {
    if (!roadmap) return;
    const markdown = formatRoadmapMarkdown(roadmap, completedTaskIds);
    const ok = await copyTextToClipboard(markdown);
    if (!ok) {
      setError('Clipboard access is unavailable. Use Download .md instead.');
      return;
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  }, [roadmap, completedTaskIds, setError]);

  const handleDownloadMarkdown = useCallback(() => {
    if (!roadmap) return;
    const markdown = formatRoadmapMarkdown(roadmap, completedTaskIds);
    downloadMarkdownFile('pathpilot-roadmap', roadmap.careerTitle, 'plan', markdown);
  }, [roadmap, completedTaskIds]);

  const handleToggleWeek = useCallback((weekNumber: number) => {
    setExpandedWeek((prev) => (prev === weekNumber ? -1 : weekNumber));
  }, []);

  const completedSet = useMemo(
    () => new Set(completedTaskIds),
    [completedTaskIds]
  );

  const { totalTasks, completedCount } = useMemo(() => {
    if (!roadmap) return { totalTasks: 0, completedCount: 0 };
    let total = 0;
    let done = 0;
    for (let w = 0; w < roadmap.weeks.length; w++) {
      const tasks = roadmap.weeks[w].dailyTasks;
      total += tasks.length;
      for (let t = 0; t < tasks.length; t++) {
        if (completedSet.has(tasks[t].id)) done += 1;
      }
    }
    return { totalTasks: total, completedCount: done };
  }, [roadmap, completedSet]);

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {loading
          ? 'Building your personalized 12-week roadmap...'
          : copied
            ? 'Roadmap summary copied to clipboard.'
            : ''}
      </div>
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight pp-text-primary">
            Personalized Learning Roadmap
          </h1>
          <p className="text-sm pp-text-muted">
            Weekly milestones, study topics, and daily 30–90 minute tasks tailored for{' '}
            <span className="pp-text-primary font-medium">{targetTitle}</span>
            {profile.semester ? ` · ${profile.year} (${profile.semester})` : ` · ${profile.year}`}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {roadmap && (
            <>
              <button
                type="button"
                onClick={handleCopySummary}
                className="px-3 py-2 text-xs font-medium border pp-btn-secondary rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5 pp-text-secondary" aria-hidden="true" />
                )}
                <span>{copied ? 'Copied!' : 'Copy Summary'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="px-3 py-2 text-xs font-medium border pp-btn-secondary rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 pp-text-secondary" aria-hidden="true" />
                <span>Download .md</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void handleGenerate(Boolean(roadmap && !isStale))}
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
          className="rounded-xl bg-rose-500/10 dark:bg-rose-950/40 border border-rose-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 text-sm text-rose-800 dark:text-rose-200">
            <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerate(false)}
            className="px-3.5 py-1.5 text-xs font-medium text-rose-800 dark:text-rose-100 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {loading && (
        <div
          className="space-y-4"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <span className="sr-only">Generating 12-week learning roadmap...</span>
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-xl pp-surface border p-6 space-y-3 animate-pulse"
            >
              <div className="h-5 w-1/3 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800/80 rounded" />
              <div className="h-20 w-full bg-slate-100 dark:bg-slate-800/50 rounded" />
            </div>
          ))}
        </div>
      )}

      {!loading && !roadmap && !error && (
        <div className="rounded-xl pp-surface border p-10 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 mx-auto rounded-xl bg-violet-500/12 dark:bg-violet-500/15 border border-violet-500/25 flex items-center justify-center">
            <Map className="w-6 h-6 text-violet-700 dark:text-violet-300" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg font-semibold pp-text-primary">
              Generate your step-by-step study plan
            </h2>
            <p className="text-sm pp-text-muted">
              Gemini will convert your missing skills and college schedule into 12 structured weekly milestones with weekly goals and achievable daily tasks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerate(false)}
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
              className="rounded-xl bg-amber-500/10 dark:bg-amber-950/35 border border-amber-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 text-sm text-amber-900 dark:text-amber-100">
                <AlertTriangle
                  className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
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
                onClick={() => void handleGenerate(false)}
                className="px-3.5 py-1.5 text-xs font-semibold text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Regenerate for {activeCareer.title}
              </button>
            </div>
          )}

          <section className="rounded-xl pp-surface border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div className="space-y-1">
              <p className="text-xs font-medium text-violet-700 dark:text-violet-300">
                {roadmap.careerTitle} · {roadmap.estimatedWeeks} Weeks
              </p>
              <p className="text-sm pp-text-secondary">{roadmap.overview}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-lg font-bold font-mono tabular-nums pp-text-primary">
                {completedCount} / {totalTasks}
              </p>
              <p className="text-xs pp-text-muted">Daily tasks completed</p>
            </div>
          </section>

          <div className="space-y-4">
            {roadmap.weeks.map((week) => (
              <RoadmapWeekCard
                key={week.weekNumber}
                week={week}
                isExpanded={expandedWeek === week.weekNumber}
                completedSet={completedSet}
                onToggleWeek={handleToggleWeek}
                onToggleTask={onToggleTask}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

const RoadmapWeekCard = memo(function RoadmapWeekCard({
  week,
  isExpanded,
  completedSet,
  onToggleWeek,
  onToggleTask,
}: {
  week: RoadmapWeek;
  isExpanded: boolean;
  completedSet: ReadonlySet<string>;
  onToggleWeek: (weekNumber: number) => void;
  onToggleTask: (taskId: string) => void;
}) {
  let weekDoneCount = 0;
  for (let i = 0; i < week.dailyTasks.length; i++) {
    if (completedSet.has(week.dailyTasks[i].id)) weekDoneCount += 1;
  }

  const panelId = `week-panel-${week.weekNumber}`;
  const headingId = `week-heading-${week.weekNumber}`;

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl pp-surface border overflow-hidden shadow-xs"
    >
      <h2 id={headingId} className="m-0">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={panelId}
          onClick={() => onToggleWeek(week.weekNumber)}
          className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5 text-xs text-violet-700 dark:text-violet-300 font-medium">
              <span>Week {week.weekNumber}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums pp-text-muted">
                {weekDoneCount}/{week.dailyTasks.length} tasks
              </span>
            </div>
            <span className="block text-base font-semibold pp-text-primary truncate">
              {week.title}
            </span>
          </div>
          {isExpanded ? (
            <ChevronUp className="w-5 h-5 pp-text-muted shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-5 h-5 pp-text-muted shrink-0" aria-hidden="true" />
          )}
        </button>
      </h2>

      {isExpanded && (
        <div
          id={panelId}
          className="px-6 pb-6 pt-2 border-t pp-divider space-y-5"
        >
          <div className="space-y-2">
            <p className="text-sm pp-text-secondary">
              <span className="font-medium pp-text-primary">Weekly Goal:</span>{' '}
              {week.focusOutcome}
            </p>
            <p className="text-xs pp-text-muted">
              <span className="font-medium pp-text-secondary">Recommended Topics:</span>{' '}
              {week.topics.join(' · ')}
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold pp-text-secondary">
              Achievable Daily Tasks
            </h3>
            <ul className="divide-y pp-divider">
              {week.dailyTasks.map((task) => {
                const done = completedSet.has(task.id);
                return (
                  <li key={task.id} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-pressed={done}
                      aria-label={`${done ? 'Mark incomplete' : 'Mark complete'}: ${task.dayLabel}, ${task.task} (${task.durationMinutes} minutes)`}
                      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer group py-0.5"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            done
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'pp-surface-inset group-hover:border-violet-500'
                          }`}
                        >
                          {done && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`text-sm ${
                              done
                                ? 'line-through pp-text-muted'
                                : 'pp-text-primary'
                            }`}
                          >
                            <span className="font-medium text-violet-700 dark:text-violet-300 mr-1.5">
                              {task.dayLabel}:
                            </span>
                            {task.task}
                          </p>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums pp-text-muted shrink-0">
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
});
