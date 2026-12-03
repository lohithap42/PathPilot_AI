import { memo, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderGit2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAbortableAction } from '../hooks/useAbortableAction';
import type {
  CareerPath,
  CareerProject,
  ProjectDifficulty,
  ProjectEvidence,
  ProjectStatus,
  SkillGapResult,
  StudentProfile,
} from '../types';
import { generateProjectsApi } from '../utils/api';
import {
  formatProjectsMarkdown,
  generatePortfolioProjectDescription,
  isCareerPlanStale,
  isProjectStatus,
  sanitizeSafeExternalUrl,
} from '../utils/careerLogic';
import {
  copyTextToClipboard,
  downloadMarkdownFile,
} from '../utils/exportMarkdown';

interface ProjectBuilderViewProps {
  profile: StudentProfile;
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  projects: CareerProject[];
  projectsCareerTitle: string | null;
  projectStatuses: Record<string, ProjectStatus>;
  projectEvidence: Record<string, ProjectEvidence>;
  onProjectsGenerated: (projects: CareerProject[], careerTitle: string) => void;
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onSaveProjectEvidence: (
    projectId: string,
    evidence: ProjectEvidence | null
  ) => void;
}

const LEVELS: Array<'All' | ProjectDifficulty> = [
  'All',
  'Beginner',
  'Intermediate',
  'Advanced',
];

export const ProjectBuilderView = memo(function ProjectBuilderView({
  profile,
  activeCareer,
  skillGap,
  projects,
  projectsCareerTitle,
  projectStatuses,
  projectEvidence,
  onProjectsGenerated,
  onUpdateProjectStatus,
  onSaveProjectEvidence,
}: ProjectBuilderViewProps) {
  const { loading, error, setError, run } = useAbortableAction();
  const [levelFilter, setLevelFilter] = useState<'All' | ProjectDifficulty>('All');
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
    projects.length > 0 &&
      activeCareer &&
      isCareerPlanStale(projectsCareerTitle, activeCareer.title)
  );

  const handleGenerate = useCallback(
    async (forceRefresh: boolean) => {
      const results = await run(
        (signal) =>
          generateProjectsApi(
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
        'Could not generate project ideas.'
      );
      if (results) {
        onProjectsGenerated(results, targetTitle);
      }
    },
    [profile, targetTitle, missingSkills, onProjectsGenerated, run]
  );

  const exportTitle = projectsCareerTitle || targetTitle;

  const handleCopySummary = useCallback(async () => {
    if (projects.length === 0) return;
    const markdown = formatProjectsMarkdown(
      projects,
      projectStatuses,
      exportTitle,
      projectEvidence
    );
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
  }, [projects, projectStatuses, exportTitle, projectEvidence, setError]);

  const handleDownloadMarkdown = useCallback(() => {
    if (projects.length === 0) return;
    const markdown = formatProjectsMarkdown(
      projects,
      projectStatuses,
      exportTitle,
      projectEvidence
    );
    downloadMarkdownFile('pathpilot-projects', exportTitle, 'portfolio', markdown);
  }, [projects, projectStatuses, exportTitle, projectEvidence]);

  const visibleProjects = useMemo(
    () =>
      levelFilter === 'All'
        ? projects
        : projects.filter((p) => p.level === levelFilter),
    [projects, levelFilter]
  );

  const completedCount = useMemo(
    () =>
      projects.filter((p) => projectStatuses[p.id] === 'completed').length,
    [projects, projectStatuses]
  );

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {loading
          ? 'Designing tailored portfolio projects...'
          : copied
            ? 'Project blueprints copied to clipboard.'
            : ''}
      </div>
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl font-bold tracking-tight pp-text-primary">
            AI Project Builder
          </h1>
          <p className="text-sm pp-text-muted">
            Practical Beginner, Intermediate, and Advanced projects tailored for{' '}
            <span className="pp-text-primary font-medium">{targetTitle}</span>
            {projects.length > 0
              ? ` · ${completedCount} of ${projects.length} completed`
              : '.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {projects.length > 0 && (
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
            onClick={() => void handleGenerate(Boolean(projects.length > 0 && !isStale))}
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
          className="rounded-xl bg-amber-500/10 dark:bg-amber-950/35 border border-amber-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 text-sm text-amber-900 dark:text-amber-100">
            <AlertTriangle
              className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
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
            onClick={() => void handleGenerate(false)}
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
          className="inline-flex flex-wrap items-center gap-1 p-1 pp-surface border rounded-lg"
        >
          {LEVELS.map((lvl) => (
            <button
              key={lvl}
              type="button"
              aria-pressed={levelFilter === lvl}
              onClick={() => setLevelFilter(lvl)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                levelFilter === lvl
                  ? 'bg-violet-600 text-white'
                  : 'pp-text-muted hover:text-[var(--pp-text-primary)]'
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
          className="grid grid-cols-1 lg:grid-cols-2 gap-5"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <span className="sr-only">Designing 5 portfolio project blueprints...</span>
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="rounded-xl pp-surface border p-6 space-y-3 animate-pulse"
            >
              <div className="h-5 w-1/2 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-14 w-full bg-slate-200 dark:bg-slate-800/70 rounded" />
              <div className="h-8 w-full bg-slate-100 dark:bg-slate-800/50 rounded" />
            </div>
          ))}
        </div>
      )}

      {!loading && projects.length === 0 && !error && (
        <div className="rounded-xl pp-surface border p-10 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 mx-auto rounded-xl bg-violet-500/12 dark:bg-violet-500/15 border border-violet-500/25 flex items-center justify-center">
            <FolderGit2 className="w-6 h-6 text-violet-700 dark:text-violet-300" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg font-semibold pp-text-primary">
              Build internship-ready portfolio projects
            </h2>
            <p className="text-sm pp-text-muted">
              Get 5 tailored project blueprints spanning Beginner, Intermediate, and Advanced difficulty with exact deliverables, work evidence tracking, and portfolio summaries.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerate(false)}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Generate Portfolio Projects</span>
          </button>
        </div>
      )}

      {!loading && visibleProjects.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {visibleProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              status={projectStatuses[project.id] ?? 'not_started'}
              evidence={projectEvidence[project.id]}
              careerTitle={exportTitle}
              requiredCareerSkills={activeCareer?.requiredSkills}
              onUpdateProjectStatus={onUpdateProjectStatus}
              onSaveProjectEvidence={onSaveProjectEvidence}
            />
          ))}
        </div>
      )}
    </div>
  );
});

const ProjectCard = memo(function ProjectCard({
  project,
  status,
  evidence,
  careerTitle,
  requiredCareerSkills,
  onUpdateProjectStatus,
  onSaveProjectEvidence,
}: {
  project: CareerProject;
  status: ProjectStatus;
  evidence?: ProjectEvidence;
  careerTitle: string;
  requiredCareerSkills?: string[];
  onUpdateProjectStatus: (projectId: string, status: ProjectStatus) => void;
  onSaveProjectEvidence: (
    projectId: string,
    evidence: ProjectEvidence | null
  ) => void;
}) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [repoInput, setRepoInput] = useState(evidence?.repoUrl ?? '');
  const [demoInput, setDemoInput] = useState(evidence?.demoUrl ?? '');
  const [notesInput, setNotesInput] = useState(evidence?.notes ?? '');
  const [evidenceError, setEvidenceError] = useState('');
  const [evidenceStatusMsg, setEvidenceStatusMsg] = useState('');
  const [copiedPortfolio, setCopiedPortfolio] = useState(false);

  useEffect(() => {
    setRepoInput(evidence?.repoUrl ?? '');
    setDemoInput(evidence?.demoUrl ?? '');
    setNotesInput(evidence?.notes ?? '');
  }, [evidence]);

  const portfolio = useMemo(
    () =>
      generatePortfolioProjectDescription({
        project,
        status,
        evidence,
        careerTitle,
        requiredCareerSkills,
      }),
    [project, status, evidence, careerTitle, requiredCareerSkills]
  );

  const hasSavedEvidence = Boolean(
    evidence && (evidence.repoUrl || evidence.demoUrl || evidence.notes.trim())
  );

  const handleSaveEvidence = (e: FormEvent) => {
    e.preventDefault();
    const rawRepo = repoInput.trim();
    const rawDemo = demoInput.trim();
    const safeRepo = rawRepo ? sanitizeSafeExternalUrl(rawRepo) : undefined;
    const safeDemo = rawDemo ? sanitizeSafeExternalUrl(rawDemo) : undefined;

    if (rawRepo && !safeRepo) {
      setEvidenceError('Repository URL must start with https:// or http://');
      return;
    }
    if (rawDemo && !safeDemo) {
      setEvidenceError('Live Demo URL must start with https:// or http://');
      return;
    }

    const safeNotes = notesInput.trim().slice(0, 600);
    setEvidenceError('');
    if (!safeRepo && !safeDemo && !safeNotes) {
      onSaveProjectEvidence(project.id, null);
      setEvidenceStatusMsg('Cleared project evidence.');
      return;
    }

    onSaveProjectEvidence(project.id, {
      ...(safeRepo ? { repoUrl: safeRepo } : {}),
      ...(safeDemo ? { demoUrl: safeDemo } : {}),
      notes: safeNotes,
      updatedAt: new Date().toISOString(),
    });
    setEvidenceStatusMsg('Work evidence saved.');
  };

  const handleCopyPortfolio = async () => {
    const ok = await copyTextToClipboard(portfolio.markdownBlock);
    if (!ok) {
      setEvidenceError('Clipboard unavailable.');
      return;
    }
    setCopiedPortfolio(true);
    setTimeout(() => setCopiedPortfolio(false), 2000);
  };

  const levelTone =
    project.level === 'Beginner'
      ? 'text-emerald-700 dark:text-emerald-300'
      : project.level === 'Intermediate'
        ? 'text-violet-700 dark:text-violet-300'
        : 'text-amber-700 dark:text-amber-300';

  const panelId = `portfolio-panel-${project.id}`;

  return (
    <article className="rounded-xl pp-surface border p-6 flex flex-col justify-between space-y-5 shadow-xs">
      <div className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className={`font-semibold ${levelTone}`}>
              {project.level}
            </span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums pp-text-muted">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{project.estimatedHours} hrs</span>
            </span>
          </div>
          <h2 className="text-lg font-bold pp-text-primary">{project.title}</h2>
          <p className="text-sm pp-text-secondary leading-relaxed">
            {project.summary}
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold pp-text-secondary">Deliverables</p>
          <ul className="space-y-1 text-xs pp-text-muted">
            {project.deliverables.map((d) => (
              <li key={d} className="flex items-start gap-2">
                <CheckCircle2
                  className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-1.5 pt-2 border-t pp-divider text-xs">
          <p className="pp-text-muted">
            <span className="font-medium pp-text-primary">Skills practiced:</span>{' '}
            {project.skillsApplied.join(' · ')}
          </p>
          {portfolio.matchedCareerSkills.length > 0 && (
            <p className="text-emerald-700 dark:text-emerald-300">
              <span className="font-medium">Career skills evidenced if completed:</span>{' '}
              {portfolio.matchedCareerSkills.join(' · ')}
            </p>
          )}
          <p className="pp-text-muted">
            <span className="font-medium pp-text-primary">Why it stands out:</span>{' '}
            {project.whyItMatters}
          </p>
          {hasSavedEvidence && (
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              {evidence?.repoUrl && (
                <a
                  href={evidence.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-300 hover:underline"
                >
                  <span>Repository Link</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
              {evidence?.demoUrl && (
                <a
                  href={evidence.demoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 hover:underline"
                >
                  <span>Live Demo</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3 pt-3 border-t pp-divider">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            aria-expanded={panelOpen}
            aria-controls={panelId}
            onClick={() => setPanelOpen((prev) => !prev)}
            className="px-3 py-1.5 text-xs font-medium text-violet-700 dark:text-violet-200 bg-violet-500/12 dark:bg-violet-500/15 hover:bg-violet-500/22 border border-violet-500/35 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {hasSavedEvidence ? 'Evidence & Portfolio' : 'Add Evidence / Portfolio'}
            </span>
            {panelOpen ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <label htmlFor={`status-${project.id}`} className="text-xs pp-text-muted">
              Status
            </label>
            <select
              id={`status-${project.id}`}
              aria-label={`Build status for ${project.title}`}
              value={status}
              onChange={(e) => {
                if (isProjectStatus(e.target.value)) {
                  onUpdateProjectStatus(project.id, e.target.value);
                }
              }}
              className="px-3 py-1.5 text-xs font-medium border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500 cursor-pointer"
            >
              <option value="not_started">Not Started</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </div>

        {panelOpen && (
          <div
            id={panelId}
            className="rounded-lg pp-surface-inset border p-4 space-y-4"
          >
            <form onSubmit={handleSaveEvidence} noValidate className="space-y-3">
              <p className="text-xs font-semibold pp-text-primary">
                Track Work Evidence
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor={`repo-${project.id}`}
                    className="block text-[11px] font-medium pp-text-muted mb-1"
                  >
                    Repository URL (https://)
                  </label>
                  <input
                    id={`repo-${project.id}`}
                    type="url"
                    value={repoInput}
                    onChange={(e) => {
                      setRepoInput(e.target.value);
                      if (evidenceError) setEvidenceError('');
                      if (evidenceStatusMsg) setEvidenceStatusMsg('');
                    }}
                    placeholder="https://github.com/username/project"
                    className="w-full px-2.5 py-1.5 text-xs border pp-surface pp-text-primary rounded-md focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                  />
                </div>
                <div>
                  <label
                    htmlFor={`demo-${project.id}`}
                    className="block text-[11px] font-medium pp-text-muted mb-1"
                  >
                    Live Demo URL (optional)
                  </label>
                  <input
                    id={`demo-${project.id}`}
                    type="url"
                    value={demoInput}
                    onChange={(e) => {
                      setDemoInput(e.target.value);
                      if (evidenceError) setEvidenceError('');
                      if (evidenceStatusMsg) setEvidenceStatusMsg('');
                    }}
                    placeholder="https://my-demo.example.com"
                    className="w-full px-2.5 py-1.5 text-xs border pp-surface pp-text-primary rounded-md focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor={`notes-${project.id}`}
                  className="block text-[11px] font-medium pp-text-muted mb-1"
                >
                  Implementation Notes / Key Outcome
                </label>
                <textarea
                  id={`notes-${project.id}`}
                  rows={2}
                  value={notesInput}
                  onChange={(e) => {
                    setNotesInput(e.target.value);
                    if (evidenceStatusMsg) setEvidenceStatusMsg('');
                  }}
                  placeholder="e.g., Added JWT auth, unit tests, and Docker setup"
                  className="w-full px-2.5 py-1.5 text-xs border pp-surface pp-text-primary rounded-md focus:outline-none focus:ring-2 focus:ring-violet-500/50"
                />
              </div>
              {evidenceError && (
                <p role="alert" className="text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{evidenceError}</span>
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-emerald-700 dark:text-emerald-300" aria-live="polite">
                  {evidenceStatusMsg}
                </span>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-md cursor-pointer"
                >
                  Save Evidence
                </button>
              </div>
            </form>

            <div className="pt-3 border-t pp-divider space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold pp-text-primary">
                  Portfolio-Ready Description
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyPortfolio()}
                  className="px-2.5 py-1 text-[11px] font-medium border pp-btn-secondary rounded inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedPortfolio ? (
                    <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{copiedPortfolio ? 'Copied!' : 'Copy Resume Bullets'}</span>
                </button>
              </div>
              <p className="text-xs pp-text-secondary leading-relaxed">
                {portfolio.summaryParagraph}
              </p>
              <ul className="space-y-1 text-xs pp-text-muted list-disc pl-4">
                {portfolio.resumeBullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </article>
  );
});
