import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Plus,
} from 'lucide-react';
import type {
  AppView,
  CareerPath,
  SkillGapResult,
  StudentProfile,
} from '../types';

interface SkillGapViewProps {
  profile: StudentProfile;
  careers: CareerPath[];
  activeCareer: CareerPath | null;
  skillGap: SkillGapResult | null;
  onSelectCareer: (careerId: string) => void;
  onAddLearnedSkill: (skill: string) => void;
  onNavigate: (view: AppView) => void;
}

export function SkillGapView({
  profile,
  careers,
  activeCareer,
  skillGap,
  onSelectCareer,
  onAddLearnedSkill,
  onNavigate,
}: SkillGapViewProps) {
  const [customSkill, setCustomSkill] = useState('');

  const handleAddCustom = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = customSkill.trim();
    if (!trimmed) return;
    onAddLearnedSkill(trimmed);
    setCustomSkill('');
  };

  if (!activeCareer || !skillGap) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            Skill Gap Analyzer
          </h1>
          <p className="text-sm text-slate-400">
            Compare your current skillset against real role requirements.
          </p>
        </div>

        <div className="rounded-xl bg-[#11182C] border border-slate-800/90 p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center">
            <Compass className="w-6 h-6 text-violet-300" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-slate-100">
              Select a target career to analyze skill gaps
            </h2>
            <p className="text-sm text-slate-400">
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            Skill Gap Analyzer
          </h1>
          <p className="text-sm text-slate-400">
            Comparing your {profile.skills.length} saved skills against{' '}
            <span className="text-slate-200 font-medium">{activeCareer.title}</span>
          </p>
        </div>

        {careers.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="skill-gap-career-select" className="text-xs text-slate-400 whitespace-nowrap">
              Target Career:
            </label>
            <select
              id="skill-gap-career-select"
              value={activeCareer.id}
              onChange={(e) => onSelectCareer(e.target.value)}
              className="px-3 py-2 text-sm bg-[#11182C] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-violet-500"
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
      <section className="rounded-xl bg-[#11182C] border border-slate-800/90 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-400">
              Role Readiness Score
            </p>
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold font-mono tabular-nums text-slate-50">
                {skillGap.readinessPercent}%
              </span>
              <span className="text-sm text-slate-400 font-mono tabular-nums">
                {skillGap.completedSkills.length} completed · {skillGap.missingSkills.length} missing
              </span>
            </div>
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

        <div className="h-3 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-violet-500 transition-all duration-300"
            style={{ width: `${skillGap.readinessPercent}%` }}
          />
        </div>

        <form onSubmit={handleAddCustom} className="flex flex-col sm:flex-row gap-2 pt-2">
          <label htmlFor="add-learned-skill" className="sr-only">
            Add a skill to your profile
          </label>
          <input
            id="add-learned-skill"
            type="text"
            value={customSkill}
            onChange={(e) => setCustomSkill(e.target.value)}
            placeholder="Learned a new skill? Add it to your profile (e.g., TypeScript, Docker)"
            className="flex-1 px-3.5 py-2 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add to Profile</span>
          </button>
        </form>
      </section>

      {/* Two-Column Completed vs Missing Skills */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl bg-[#11182C] border border-slate-800/90 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>Completed Skills</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-emerald-300">
              {skillGap.completedSkills.length} matched
            </span>
          </div>

          {skillGap.completedSkills.length === 0 ? (
            <p className="text-sm text-slate-400 py-4">
              None of the required skills match your current list yet. Mark skills below as you learn them!
            </p>
          ) : (
            <ul className="divide-y divide-slate-800/80">
              {skillGap.completedSkills.map((skill) => (
                <li
                  key={skill}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <span className="text-slate-100 font-medium">{skill}</span>
                  <span className="text-xs text-emerald-400 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ready</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl bg-[#11182C] border border-slate-800/90 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span>Missing Skills to Build</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-amber-300">
              {skillGap.missingSkills.length} remaining
            </span>
          </div>

          {skillGap.missingSkills.length === 0 ? (
            <p className="text-sm text-emerald-300 py-4">
              You have covered every listed core skill for {activeCareer.title}! Focus on building intermediate and advanced projects next.
            </p>
          ) : (
            <ul className="divide-y divide-slate-800/80">
              {skillGap.missingSkills.map((skill) => (
                <li
                  key={skill}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <span className="text-slate-200">{skill}</span>
                  <button
                    type="button"
                    onClick={() => onAddLearnedSkill(skill)}
                    className="px-3 py-1 text-xs font-medium text-violet-200 bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/30 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Mark Learned
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
