import { memo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  FolderGit2,
  Plus,
} from 'lucide-react';
import type {
  AppView,
  CareerPath,
  CareerReadinessEvidence,
  MissingSkillGuidance,
  SkillEvidenceItem,
  SkillGapResult,
  StudentProfile,
} from '../types';

interface SkillGapViewProps {
  profile: StudentProfile;
  careers: CareerPath[];
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  readinessEvidence: CareerReadinessEvidence | null;
  onSelectCareer: (careerId: string) => void;
  onAddLearnedSkill: (skill: string) => void;
  onNavigate: (view: AppView) => void;
}

export const SkillGapView = memo(function SkillGapView({
  profile,
  careers,
  activeCareer,
  skillGap,
  readinessEvidence,
  onSelectCareer,
  onAddLearnedSkill,
  onNavigate,
}: SkillGapViewProps) {
  const [customSkill, setCustomSkill] = useState('');
  const [skillError, setSkillError] = useState('');
  const [skillAnnouncement, setSkillAnnouncement] = useState('');
  const skillInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddSkillWithFeedback = (skillName: string) => {
    onAddLearnedSkill(skillName);
    setSkillAnnouncement(`Added ${skillName} to your saved skills.`);
  };

  const handleAddCustom = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customSkill.trim();
    if (!trimmed) {
      setSkillError('Enter a skill name to add to your profile.');
      skillInputRef.current?.focus();
      return;
    }
    handleAddSkillWithFeedback(trimmed);
    setCustomSkill('');
    setSkillError('');
  };

  if (!activeCareer || !skillGap) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight pp-text-primary">
            Skill Gap Analyzer
          </h1>
          <p className="text-sm pp-text-muted">
            Compare your current skillset against real role requirements.
          </p>
        </div>

        <div className="rounded-xl pp-surface border p-10 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 mx-auto rounded-xl bg-violet-500/12 dark:bg-violet-500/15 border border-violet-500/25 flex items-center justify-center">
            <Compass className="w-6 h-6 text-violet-700 dark:text-violet-300" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-semibold pp-text-primary">
              Select a target career to analyze skill gaps
            </h2>
            <p className="text-sm pp-text-muted">
              Discover 3 AI-recommended careers first, then choose the path you want to compare against your current skills.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('careers')}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <span>Go to Career Discovery</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  const displayedReadiness =
    readinessEvidence?.transparentScorePercent ?? skillGap.readinessPercent;
  const evidenceItems =
    readinessEvidence?.skillEvidence ??
    skillGap.completedSkills.map((skill) => ({
      skill,
      evidenceType: 'studied' as const,
      projectTitles: [],
    }));
  const missingGuidance =
    readinessEvidence?.missingSkillGuidance ??
    skillGap.missingSkills.map((skill) => ({
      skill,
      actionTip: `Study core ${skill} concepts and apply them in a small mini-project.`,
      sourceHint: 'Hands-on mini sprint',
    }));

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {skillAnnouncement}
      </div>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight pp-text-primary">
            Skill Gap Analyzer
          </h1>
          <p className="text-sm pp-text-muted">
            Comparing your {Array.isArray(profile.skills) ? profile.skills.length : 0} saved skills and completed projects against{' '}
            <span className="pp-text-primary font-medium">{activeCareer.title}</span>
          </p>
        </div>

        {careers.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="skill-gap-career-select" className="text-xs pp-text-muted whitespace-nowrap">
              Target Career:
            </label>
            <select
              id="skill-gap-career-select"
              value={activeCareer.id}
              onChange={(e) => onSelectCareer(e.target.value)}
              className="px-3 py-2 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
            >
              {careers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Readiness Summary Bar */}
      <section className="rounded-xl pp-surface border p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium pp-text-muted">
              Evidence-Weighted Career Readiness
            </p>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl font-bold font-mono tabular-nums pp-text-primary">
                {displayedReadiness}%
              </span>
              {readinessEvidence ? (
                <span className="text-sm pp-text-muted font-mono tabular-nums">
                  {readinessEvidence.demonstratedCount} demonstrated · {readinessEvidence.studiedCount} studied · {readinessEvidence.missingCount} missing
                </span>
              ) : (
                <span className="text-sm pp-text-muted font-mono tabular-nums">
                  {skillGap.completedSkills.length} completed · {skillGap.missingSkills.length} missing
                </span>
              )}
            </div>
            {readinessEvidence && (
              <p className="text-xs pp-text-muted">
                Transparent formula: {readinessEvidence.formulaSummary} (Skill coverage: {readinessEvidence.skillCoveragePercent}%; Project-verified: {readinessEvidence.evidenceVerifiedPercent}%)
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('roadmap')}
            className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap cursor-pointer"
          >
            <span>Generate Roadmap for Missing Skills</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          role="progressbar"
          aria-label={`Evidence-weighted career readiness for ${activeCareer.title}`}
          aria-valuenow={displayedReadiness}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-3 rounded-full overflow-hidden"
          style={{ backgroundColor: 'var(--pp-track)' }}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-violet-500 transition-all duration-300"
            style={{ width: `${displayedReadiness}%` }}
          />
        </div>

        <form onSubmit={handleAddCustom} noValidate className="flex flex-col sm:flex-row gap-2 pt-2">
          <label htmlFor="add-learned-skill" className="sr-only">
            Add a skill to your profile (required)
          </label>
          <input
            ref={skillInputRef}
            id="add-learned-skill"
            type="text"
            required
            aria-required="true"
            aria-invalid={Boolean(skillError)}
            aria-describedby={skillError ? 'add-learned-skill-error' : undefined}
            value={customSkill}
            onChange={(e) => {
              setCustomSkill(e.target.value);
              if (skillError) setSkillError('');
            }}
            placeholder="Learned a new skill? Add it to your profile (e.g., TypeScript, Docker)"
            className="flex-1 px-3.5 py-2 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
          />
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium border pp-btn-secondary rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add to Profile</span>
          </button>
        </form>
        {skillError && (
          <p id="add-learned-skill-error" role="alert" className="text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{skillError}</span>
          </p>
        )}
      </section>

      {/* Two-Column Evidence vs Missing Skills */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SkillEvidenceSection
          evidenceItems={evidenceItems}
          onNavigateProjects={() => onNavigate('projects')}
        />
        <MissingSkillsSection
          missingGuidance={missingGuidance}
          careerTitle={activeCareer.title}
          onAddLearnedSkill={handleAddSkillWithFeedback}
        />
      </div>
    </div>
  );
});

const SkillEvidenceSection = memo(function SkillEvidenceSection({
  evidenceItems,
  onNavigateProjects,
}: {
  evidenceItems: SkillEvidenceItem[];
  onNavigateProjects: () => void;
}) {
  const demonstratedCount = evidenceItems.filter(
    (item) => item.evidenceType === 'demonstrated'
  ).length;
  const studiedCount = evidenceItems.length - demonstratedCount;

  return (
    <section className="rounded-xl pp-surface border p-6 space-y-4 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold pp-text-primary flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>Skill Evidence</span>
        </h2>
        <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
          {demonstratedCount} verified · {studiedCount} studied
        </span>
      </div>

      {evidenceItems.length === 0 ? (
        <p className="text-sm pp-text-muted py-4">
          None of the required skills match your current list yet. Mark skills below as you learn them or complete a project!
        </p>
      ) : (
        <ul className="divide-y pp-divider">
          {evidenceItems.map((item) => {
            const isDemonstrated = item.evidenceType === 'demonstrated';
            return (
              <li
                key={item.skill}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div className="min-w-0 space-y-0.5">
                  <span className="pp-text-primary font-medium block">
                    {item.skill}
                  </span>
                  <span className="text-xs pp-text-muted block">
                    {isDemonstrated
                      ? `Demonstrated in: ${item.projectTitles.join(', ')}`
                      : 'Self-reported in profile · complete a project applying this skill for 100% credit'}
                  </span>
                </div>

                {isDemonstrated ? (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 shrink-0">
                    <FolderGit2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Project-Verified</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={onNavigateProjects}
                    className="self-start sm:self-auto text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Studied</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
});

const MissingSkillsSection = memo(function MissingSkillsSection({
  missingGuidance,
  careerTitle,
  onAddLearnedSkill,
}: {
  missingGuidance: MissingSkillGuidance[];
  careerTitle: string;
  onAddLearnedSkill: (skill: string) => void;
}) {
  return (
    <section className="rounded-xl pp-surface border p-6 space-y-4 shadow-xs">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold pp-text-primary flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>Missing Skills &amp; How to Improve</span>
        </h2>
        <span className="text-xs font-mono tabular-nums text-amber-700 dark:text-amber-300">
          {missingGuidance.length} remaining
        </span>
      </div>

      {missingGuidance.length === 0 ? (
        <p className="text-sm text-emerald-700 dark:text-emerald-300 py-4">
          You have covered every listed core skill for {careerTitle}! Focus on turning studied skills into project-verified portfolio work.
        </p>
      ) : (
        <ul className="divide-y pp-divider">
          {missingGuidance.map((item) => (
            <li
              key={item.skill}
              className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-sm"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="pp-text-primary font-medium">{item.skill}</span>
                  <span className="text-[11px] text-violet-700 dark:text-violet-300">
                    {item.sourceHint}
                  </span>
                </div>
                <p className="text-xs pp-text-muted leading-relaxed">
                  {item.actionTip}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onAddLearnedSkill(item.skill)}
                aria-label={`Mark ${item.skill} as learned`}
                className="self-start px-3 py-1.5 text-xs font-medium text-violet-700 dark:text-violet-200 bg-violet-500/12 dark:bg-violet-500/15 hover:bg-violet-500/22 border border-violet-500/35 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Mark Studied
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
});
