import { useState, type FormEvent } from 'react';
import { Compass, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { SAMPLE_FIRST_YEAR_PROFILE } from '../data/opportunities';
import type { EducationLevel, StudentProfile } from '../types';
import {
  parseCommaSeparatedList,
  validateStudentProfile,
  type ProfileValidationErrors,
} from '../utils/careerLogic';

const EDUCATION_LEVELS: EducationLevel[] = [
  'Undergraduate (Bachelor)',
  'Diploma / Associate',
  'Postgraduate (Master)',
  'High School / Pre-University',
];

const YEAR_OPTIONS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year / Final Year',
  'Incoming Freshman',
];

const SUGGESTED_INTERESTS = [
  'Web Development',
  'Applied AI & ML',
  'Cloud & DevOps',
  'Cybersecurity',
  'Mobile Apps',
  'Embedded & IoT',
  'Data Science',
  'UI/UX Engineering',
];

const SUGGESTED_SKILLS = [
  'C Programming',
  'Python',
  'Java',
  'JavaScript',
  'HTML',
  'CSS',
  'Git',
  'SQL',
  'React',
  'TypeScript',
];

interface OnboardingFormProps {
  initialProfile?: StudentProfile | null;
  mode: 'onboarding' | 'edit';
  onSave: (profile: StudentProfile) => void;
  onCancel?: () => void;
  onResetDemo?: () => void;
}

export function OnboardingForm({
  initialProfile,
  mode,
  onSave,
  onCancel,
  onResetDemo,
}: OnboardingFormProps) {
  const [name, setName] = useState(initialProfile?.name ?? '');
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    initialProfile?.educationLevel ?? 'Undergraduate (Bachelor)'
  );
  const [degree, setDegree] = useState(initialProfile?.degree ?? 'B.Tech');
  const [branch, setBranch] = useState(initialProfile?.branch ?? '');
  const [year, setYear] = useState(initialProfile?.year ?? '1st Year');
  const [interests, setInterests] = useState<string[]>(
    initialProfile?.interests ?? []
  );
  const [interestInput, setInterestInput] = useState('');
  const [skills, setSkills] = useState<string[]>(initialProfile?.skills ?? []);
  const [skillInput, setSkillInput] = useState('');
  const [careerGoal, setCareerGoal] = useState(
    initialProfile?.careerGoal ?? ''
  );
  const [errors, setErrors] = useState<ProfileValidationErrors>({});
  const [confirmReset, setConfirmReset] = useState(false);

  const addInterest = (value: string) => {
    const parsed = parseCommaSeparatedList(value);
    if (parsed.length === 0) return;
    setInterests((prev) => {
      const lower = new Set(prev.map((i) => i.toLowerCase()));
      const additions = parsed.filter((i) => !lower.has(i.toLowerCase()));
      return [...prev, ...additions];
    });
    setInterestInput('');
    setErrors((e) => ({ ...e, interests: undefined }));
  };

  const addSkill = (value: string) => {
    const parsed = parseCommaSeparatedList(value);
    if (parsed.length === 0) return;
    setSkills((prev) => {
      const lower = new Set(prev.map((s) => s.toLowerCase()));
      const additions = parsed.filter((s) => !lower.has(s.toLowerCase()));
      return [...prev, ...additions];
    });
    setSkillInput('');
    setErrors((e) => ({ ...e, skills: undefined }));
  };

  const handleFillSample = () => {
    setName(SAMPLE_FIRST_YEAR_PROFILE.name);
    setEducationLevel(SAMPLE_FIRST_YEAR_PROFILE.educationLevel);
    setDegree(SAMPLE_FIRST_YEAR_PROFILE.degree);
    setBranch(SAMPLE_FIRST_YEAR_PROFILE.branch);
    setYear(SAMPLE_FIRST_YEAR_PROFILE.year);
    setInterests(SAMPLE_FIRST_YEAR_PROFILE.interests);
    setSkills(SAMPLE_FIRST_YEAR_PROFILE.skills);
    setCareerGoal(SAMPLE_FIRST_YEAR_PROFILE.careerGoal);
    setErrors({});
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    const finalInterests = interestInput.trim()
      ? Array.from(new Set([...interests, ...parseCommaSeparatedList(interestInput)]))
      : interests;
    const finalSkills = skillInput.trim()
      ? Array.from(new Set([...skills, ...parseCommaSeparatedList(skillInput)]))
      : skills;

    const candidate = {
      name: name.trim(),
      educationLevel,
      degree: degree.trim(),
      branch: branch.trim(),
      year: year.trim(),
      interests: finalInterests,
      skills: finalSkills,
      careerGoal: careerGoal.trim(),
    };

    const validationErrors = validateStudentProfile(candidate);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSave({
      ...candidate,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {mode === 'onboarding' && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-800/80">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 text-violet-300 text-sm font-medium">
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>PathPilot AI · Student Setup</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-50">
              Build your personal career profile
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              Tell PathPilot AI about your degree, current skills, and interests so we can tailor career paths, skill gaps, roadmaps, and projects to your exact stage.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFillSample}
            className="self-start sm:self-auto px-4 py-2 text-xs font-medium text-violet-200 bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fill Sample Profile
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label
            htmlFor="student-name"
            className="block text-sm font-medium text-slate-200 mb-1.5"
          >
            Full Name
          </label>
          <input
            id="student-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            placeholder="e.g., Aarav Sharma"
            className="w-full px-3.5 py-2.5 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
          />
          {errors.name && (
            <p className="mt-1.5 text-xs text-rose-400">{errors.name}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="education-level"
            className="block text-sm font-medium text-slate-200 mb-1.5"
          >
            Education Level
          </label>
          <select
            id="education-level"
            value={educationLevel}
            onChange={(e) => setEducationLevel(e.target.value as EducationLevel)}
            className="w-full px-3.5 py-2.5 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
          >
            {EDUCATION_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="student-degree"
            className="block text-sm font-medium text-slate-200 mb-1.5"
          >
            Degree Program
          </label>
          <input
            id="student-degree"
            type="text"
            value={degree}
            onChange={(e) => {
              setDegree(e.target.value);
              setErrors((prev) => ({ ...prev, degree: undefined }));
            }}
            placeholder="e.g., B.Tech, B.E., B.Sc"
            className="w-full px-3.5 py-2.5 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
          />
          {errors.degree && (
            <p className="mt-1.5 text-xs text-rose-400">{errors.degree}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="student-branch"
            className="block text-sm font-medium text-slate-200 mb-1.5"
          >
            Branch / Major
          </label>
          <input
            id="student-branch"
            type="text"
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value);
              setErrors((prev) => ({ ...prev, branch: undefined }));
            }}
            placeholder="e.g., Computer Science, ECE, Mechanical"
            className="w-full px-3.5 py-2.5 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
          />
          {errors.branch && (
            <p className="mt-1.5 text-xs text-rose-400">{errors.branch}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="student-year"
            className="block text-sm font-medium text-slate-200 mb-1.5"
          >
            Current Year
          </label>
          <select
            id="student-year"
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setErrors((prev) => ({ ...prev, year: undefined }));
            }}
            className="w-full px-3.5 py-2.5 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
          >
            {YEAR_OPTIONS.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
          {errors.year && (
            <p className="mt-1.5 text-xs text-rose-400">{errors.year}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="career-goal"
            className="block text-sm font-medium text-slate-200 mb-1.5"
          >
            Career Goal or Exploration Focus
          </label>
          <input
            id="career-goal"
            type="text"
            value={careerGoal}
            onChange={(e) => {
              setCareerGoal(e.target.value);
              setErrors((prev) => ({ ...prev, careerGoal: undefined }));
            }}
            placeholder="e.g., Prepare for summer SWE internships or explore AI engineering"
            className="w-full px-3.5 py-2.5 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
          />
          {errors.careerGoal && (
            <p className="mt-1.5 text-xs text-rose-400">{errors.careerGoal}</p>
          )}
        </div>
      </div>

      {/* Interests section */}
      <div className="space-y-2.5 pt-2 border-t border-slate-800/70">
        <label
          htmlFor="interests-input"
          className="block text-sm font-medium text-slate-200"
        >
          Technical & Career Interests
        </label>
        <div className="flex gap-2">
          <input
            id="interests-input"
            type="text"
            value={interestInput}
            onChange={(e) => setInterestInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addInterest(interestInput);
              }
            }}
            placeholder="Type an interest (e.g., Web Development, Robotics) and press Add"
            className="flex-1 px-3.5 py-2 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          />
          <button
            type="button"
            onClick={() => addInterest(interestInput)}
            className="px-4 py-2 text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg border border-slate-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {SUGGESTED_INTERESTS.filter(
            (item) =>
              !interests.some((i) => i.toLowerCase() === item.toLowerCase())
          ).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => addInterest(item)}
              className="px-2.5 py-1 text-xs text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-700/80 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              + {item}
            </button>
          ))}
        </div>

        {interests.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {interests.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() =>
                  setInterests((prev) => prev.filter((i) => i !== item))
                }
                aria-label={`Remove interest ${item}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-violet-500/20 text-violet-100 border border-violet-400/35 rounded-md hover:bg-violet-500/30 transition-colors cursor-pointer"
              >
                <span>{item}</span>
                <X className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {errors.interests && (
          <p className="text-xs text-rose-400">{errors.interests}</p>
        )}
      </div>

      {/* Skills section */}
      <div className="space-y-2.5 pt-2 border-t border-slate-800/70">
        <label
          htmlFor="skills-input"
          className="block text-sm font-medium text-slate-200"
        >
          Current Skills (even beginner level)
        </label>
        <div className="flex gap-2">
          <input
            id="skills-input"
            type="text"
            value={skillInput}
            onChange={(e) => setSkillInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addSkill(skillInput);
              }
            }}
            placeholder="Type a skill (e.g., Python, C, HTML, Excel) and press Add"
            className="flex-1 px-3.5 py-2 text-sm bg-[#0B1120] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          />
          <button
            type="button"
            onClick={() => addSkill(skillInput)}
            className="px-4 py-2 text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg border border-slate-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {SUGGESTED_SKILLS.filter(
            (item) =>
              !skills.some((s) => s.toLowerCase() === item.toLowerCase())
          ).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => addSkill(item)}
              className="px-2.5 py-1 text-xs text-slate-300 bg-slate-900 hover:bg-slate-800 border border-slate-700/80 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              + {item}
            </button>
          ))}
        </div>

        {skills.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {skills.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() =>
                  setSkills((prev) => prev.filter((s) => s !== item))
                }
                aria-label={`Remove skill ${item}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-indigo-500/20 text-indigo-100 border border-indigo-400/35 rounded-md hover:bg-indigo-500/30 transition-colors cursor-pointer"
              >
                <span>{item}</span>
                <X className="w-3.5 h-3.5 text-indigo-300" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {errors.skills && (
          <p className="text-xs text-rose-400">{errors.skills}</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800/80">
        <div>
          {mode === 'edit' && onResetDemo && !confirmReset && (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3.5 py-2 text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-950/30 hover:bg-rose-950/50 border border-rose-500/35 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Demo Data</span>
            </button>
          )}
          {mode === 'edit' && onResetDemo && confirmReset && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-rose-300">Clear saved profile &amp; progress?</span>
              <button
                type="button"
                onClick={onResetDemo}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Keep Data
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 ml-auto">
          {mode === 'edit' && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2.5 text-sm font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 rounded-lg border border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>
              {mode === 'onboarding' ? 'Launch My Career Dashboard' : 'Save Profile Changes'}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
