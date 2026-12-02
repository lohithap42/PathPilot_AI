import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FolderGit2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {
  CareerPath,
  CareerProject,
  ProjectDifficulty,
  ProjectStatus,
  SkillGapResult,
  StudentProfile,
} from '../types';
import { generateProjectsApi } from '../utils/api';
import {
  formatProjectsMarkdown,
  isCareerPlanStale,
} from '../utils/careerLogic';

interface ProjectBuilderViewProps {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  projects: CareerProject[];
  projectsCareerTitle: string | null;
  projectStatuses: Record<string, ProjectStatus>;
  onProjectsGenerated: (projects: CareerProject[], careerTitle: string) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
}

const LEVELS: Array<'All' | ProjectDifficulty> = [
  'All',
  'Beginner',
  'Intermediate',
  'Advanced',
];

export function ProjectBuilderView({
  profile,
  activeCareer,
  skillGap,
  projects,
  projectsCareerTitle,
  projectStatuses,
  onProjectsGenerated,
  onUpdateProjectStatus,
}: ProjectBuilderViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<'All' | ProjectDifficulty>('All');
  const [copied, setCopied] = useState(false);

  const targetTitle = activeCareer?.title || profile.careerGoal;
  const missingSkills = skillGap?.missingSkills ?? [];
  const isStale = Boolean(
    projects.length > 0 &&
      activeCareer &&
      isCareerPlanStale(projectsCareerTitle, activeCareer.title)
  );

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await generateProjectsApi({
        profile,
        careerTitle: targetTitle,
        missingSkills,
      });
      onProjectsGenerated(results, targetTitle);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not generate project ideas.'
      );
    } finally {
      setLoading(false);
    }
  };

  const exportTitle = projectsCareerTitle || targetTitle;

  const handleCopySummary = async () => {
    if (projects.length === 0) return;
    const markdown = formatProjectsMarkdown(
      projects,
      projectStatuses,
      exportTitle
    );
    try {
      await navigator.clipboard?.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  const handleDownloadMarkdown = () => {
    if (projects.length === 0) return;
    const markdown = formatProjectsMarkdown(
      projects,
      projectStatuses,
      exportTitle
    );
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = exportTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `pathpilot-projects-${slug || 'portfolio'}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const visibleProjects =
    levelFilter === 'All'
      ? projects
      : projects.filter((p) => p.level === levelFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            AI Project Builder
          </h1>
          <p className="text-sm text-slate-400">
            Practical Beginner, Intermediate, and Advanced projects tailored for{' '}
            <span className="text-slate-200 font-medium">{targetTitle}</span>.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          {projects.length > 0 && (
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
                ? 'Designing Projects...'
                : projects.length > 0
                  ? 'Generate Fresh Projects'
                  : 'Generate Portfolio Projects'}
            </span>
          </button>
        </div>
      </div>

      {!loading && isStale && activeCareer && projectsCareerTitle && (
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
              These projects were generated for{' '}
              <strong className="font-semibold">{projectsCareerTitle}</strong>,
              while your active target career is{' '}
              <strong className="font-semibold">{activeCareer.title}</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            className="px-3.5 py-1.5 text-xs font-semibold text-amber-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Refresh for {activeCareer.title}
          </button>
        </div>
      )}

      {projects.length > 0 && (
        <div
          role="group"
          aria-label="Filter projects by difficulty"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#11182C] border border-slate-800/90 rounded-lg"
        >
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(lvl)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                levelFilter === lvl
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      )}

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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5" aria-busy="true">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="rounded-xl bg-[#11182C] border border-slate-800/90 p-6 space-y-3 animate-pulse"
            >
              <div className="h-5 w-1/2 bg-slate-800 rounded" />
              <div className="h-14 w-full bg-slate-800/70 rounded" />
              <div className="h-8 w-full bg-slate-800/50 rounded" />
            </div>
          ))}
        </div>
      )}

      {!loading && projects.length === 0 && !error && (
        <div className="rounded-xl bg-[#11182C] border border-slate-800/90 p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center">
            <FolderGit2 className="w-6 h-6 text-violet-300" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg font-semibold text-slate-100">
              Build internship-ready portfolio projects
            </h2>
            <p className="text-sm text-slate-400">
              Get 5 tailored project blueprints spanning Beginner, Intermediate, and Advanced difficulty with exact deliverables.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Generate Portfolio Projects</span>
          </button>
        </div>
      )}

      {!loading && visibleProjects.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {visibleProjects.map((project) => {
            const status = projectStatuses[project.id] ?? 'not_started';
            const levelTone =
              project.level === 'Beginner'
                ? 'text-emerald-300'
                : project.level === 'Intermediate'
                  ? 'text-violet-300'
                  : 'text-amber-300';

            return (
              <article
                key={project.id}
                className="rounded-xl bg-[#11182C] border border-slate-800/90 p-6 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className={`font-semibold ${levelTone}`}>
                        {project.level}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-400">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{project.estimatedHours} hrs</span>
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-slate-50">
                      {project.title}
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {project.summary}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-300">
                      Deliverables
                    </p>
                    <ul className="space-y-1 text-xs text-slate-400">
                      {project.deliverables.map((d) => (
                        <li key={d} className="flex items-start gap-2">
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-violet-400 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-800/80 text-xs">
                    <p className="text-slate-400">
                      <span className="font-medium text-slate-200">Skills practiced:</span>{' '}
                      {project.skillsApplied.join(' · ')}
                    </p>
                    <p className="text-slate-400">
                      <span className="font-medium text-slate-200">Why it stands out:</span>{' '}
                      {project.whyItMatters}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
                  <label
                    htmlFor={`status-${project.id}`}
                    className="text-xs text-slate-400"
                  >
                    Build Status
                  </label>
                  <select
                    id={`status-${project.id}`}
                    value={status}
                    onChange={(e) =>
                      onUpdateProjectStatus(
                        project.id,
                        e.target.value as ProjectStatus
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium bg-[#0B1120] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-violet-500 cursor-pointer"
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
