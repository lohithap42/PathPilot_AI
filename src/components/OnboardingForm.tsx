import { memo, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Compass, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { SAMPLE_FIRST_YEAR_PROFILE } from '../data/opportunities';
import type { EducationLevel, StudentProfile } from '../types';
import {
  inferDefaultSemesterForYear,
  isEducationLevel,
  mergeUniqueListItems,
  parseCommaSeparatedList,
  SEMESTER_OPTIONS,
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
  defaultFullName?: string;
  mode: 'onboarding' | 'edit';
  onSave: (profile: StudentProfile) => void;
  onCancel?: () => void;
  onResetDemo?: () => void;
}

export const OnboardingForm = memo(function OnboardingForm({
  initialProfile,
  defaultFullName,
  mode,
  onSave,
  onCancel,
  onResetDemo,
}: OnboardingFormProps) {
  const [name, setName] = useState(
    initialProfile?.name ?? defaultFullName ?? ''
  );
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    initialProfile?.educationLevel ?? 'Undergraduate (Bachelor)'
  );
  const [degree, setDegree] = useState(initialProfile?.degree ?? 'B.Tech');
  const [branch, setBranch] = useState(initialProfile?.branch ?? '');
  const [year, setYear] = useState(initialProfile?.year ?? '1st Year');
  const [semester, setSemester] = useState(
    initialProfile?.semester ||
      inferDefaultSemesterForYear(initialProfile?.year ?? '1st Year')
  );
  const [interests, setInterests] = useState<string[]>(() =>
    Array.isArray(initialProfile?.interests) ? initialProfile.interests : []
  );
  const [interestInput, setInterestInput] = useState('');
  const [skills, setSkills] = useState<string[]>(() =>
    Array.isArray(initialProfile?.skills) ? initialProfile.skills : []
  );
  const [skillInput, setSkillInput] = useState('');
  const [careerGoal, setCareerGoal] = useState(
    initialProfile?.careerGoal ?? ''
  );
  const [errors, setErrors] = useState<ProfileValidationErrors>({});
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusAnnouncement, setStatusAnnouncement] = useState('');
  const formRef = useRef<HTMLFormElement | null>(null);

  const availableInterests = useMemo(() => {
    const owned = new Set(interests.map((i) => i.toLowerCase()));
    return SUGGESTED_INTERESTS.filter((item) => !owned.has(item.toLowerCase()));
  }, [interests]);

  const availableSkills = useMemo(() => {
    const owned = new Set(skills.map((s) => s.toLowerCase()));
    return SUGGESTED_SKILLS.filter((item) => !owned.has(item.toLowerCase()));
  }, [skills]);

  const addInterest = (value: string) => {
    const parsed = parseCommaSeparatedList(value);
    if (parsed.length === 0) return;
    setInterests((prev) => {
      const lower = new Set(prev.map((i) => i.toLowerCase()));
      const additions = parsed.filter((i) => !lower.has(i.toLowerCase()));
      if (additions.length > 0) {
        setStatusAnnouncement(`Added interest: ${additions.join(', ')}`);
      }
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
      if (additions.length > 0) {
        setStatusAnnouncement(`Added skill: ${additions.join(', ')}`);
      }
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
    setSemester(SAMPLE_FIRST_YEAR_PROFILE.semester ?? 'Semester 2');
    setInterests(SAMPLE_FIRST_YEAR_PROFILE.interests);
    setSkills(SAMPLE_FIRST_YEAR_PROFILE.skills);
    setCareerGoal(SAMPLE_FIRST_YEAR_PROFILE.careerGoal);
    setErrors({});
    setConfirmReset(false);
    setStatusAnnouncement('Sample student profile filled into form.');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    const finalInterests = mergeUniqueListItems(interests, interestInput);
    const finalSkills = mergeUniqueListItems(skills, skillInput);

    const candidate = {
      name: name.trim(),
      educationLevel,
      degree: degree.trim(),
      branch: branch.trim(),
      year: year.trim(),
      semester: semester.trim(),
      interests: finalInterests,
      skills: finalSkills,
      careerGoal: careerGoal.trim(),
    };

    const validationErrors = validateStudentProfile(candidate);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstErrorFieldId: Array<[keyof ProfileValidationErrors, string]> = [
        ['name', 'student-name'],
        ['degree', 'student-degree'],
        ['branch', 'student-branch'],
        ['year', 'student-year'],
        ['careerGoal', 'career-goal'],
        ['interests', 'interests-input'],
        ['skills', 'skills-input'],
      ];
      for (let i = 0; i < firstErrorFieldId.length; i++) {
        const [fieldKey, elementId] = firstErrorFieldId[i];
        if (validationErrors[fieldKey]) {
          formRef.current?.querySelector<HTMLElement>(`#${elementId}`)?.focus();
          break;
        }
      }
      setStatusAnnouncement('Please fix the highlighted required profile fields.');
      return;
    }

    onSave({
      ...candidate,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {statusAnnouncement}
      </div>
      {mode === 'onboarding' && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b pp-divider">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 text-violet-700 dark:text-violet-300 text-sm font-medium">
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>PathPilot AI · Student Setup</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight pp-text-primary">
              Build your personal career profile
            </h1>
            <p className="text-sm pp-text-muted max-w-2xl">
              Tell PathPilot AI about your degree, current skills, and interests so we can tailor career paths, skill gaps, roadmaps, and projects to your exact stage.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFillSample}
            className="self-start sm:self-auto px-4 py-2 text-xs font-medium text-violet-700 dark:text-violet-200 bg-violet-500/12 dark:bg-violet-500/15 hover:bg-violet-500/22 border border-violet-500/35 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fill Sample Profile
          </button>
        </div>
      )}

      <p className="text-xs pp-text-muted">
        Fields marked with <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span> are required.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <label
            htmlFor="student-name"
            className="block text-sm font-medium pp-text-secondary mb-1.5"
          >
            Full Name <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
          </label>
          <input
            id="student-name"
            type="text"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'student-name-error' : undefined}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            placeholder="e.g., Aarav Sharma"
            className="w-full px-3.5 py-2.5 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
          />
          {errors.name && (
            <p id="student-name-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{errors.name}</span>
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="education-level"
            className="block text-sm font-medium pp-text-secondary mb-1.5"
          >
            Education Level <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
          </label>
          <select
            id="education-level"
            required
            aria-required="true"
            value={educationLevel}
            onChange={(e) => {
              if (isEducationLevel(e.target.value)) {
                setEducationLevel(e.target.value);
              }
            }}
            className="w-full px-3.5 py-2.5 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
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
            className="block text-sm font-medium pp-text-secondary mb-1.5"
          >
            Degree Program <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
          </label>
          <input
            id="student-degree"
            type="text"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.degree)}
            aria-describedby={errors.degree ? 'student-degree-error' : undefined}
            value={degree}
            onChange={(e) => {
              setDegree(e.target.value);
              setErrors((prev) => ({ ...prev, degree: undefined }));
            }}
            placeholder="e.g., B.Tech, B.E., B.Sc"
            className="w-full px-3.5 py-2.5 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
          />
          {errors.degree && (
            <p id="student-degree-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{errors.degree}</span>
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="student-branch"
            className="block text-sm font-medium pp-text-secondary mb-1.5"
          >
            Branch / Major <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
          </label>
          <input
            id="student-branch"
            type="text"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.branch)}
            aria-describedby={errors.branch ? 'student-branch-error' : undefined}
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value);
              setErrors((prev) => ({ ...prev, branch: undefined }));
            }}
            placeholder="e.g., Computer Science, ECE, Mechanical"
            className="w-full px-3.5 py-2.5 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
          />
          {errors.branch && (
            <p id="student-branch-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{errors.branch}</span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="student-year"
              className="block text-sm font-medium pp-text-secondary mb-1.5"
            >
              Current Year <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
            </label>
            <select
              id="student-year"
              required
              aria-required="true"
              aria-invalid={Boolean(errors.year)}
              aria-describedby={errors.year ? 'student-year-error' : undefined}
              value={year}
              onChange={(e) => {
                const nextYear = e.target.value;
                setYear(nextYear);
                setSemester(inferDefaultSemesterForYear(nextYear));
                setErrors((prev) => ({ ...prev, year: undefined }));
              }}
              className="w-full px-3.5 py-2.5 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
            >
              {YEAR_OPTIONS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
            {errors.year && (
              <p id="student-year-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.year}</span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="student-semester"
              className="block text-sm font-medium pp-text-secondary mb-1.5"
            >
              Current Semester
            </label>
            <select
              id="student-semester"
              aria-invalid={Boolean(errors.semester)}
              aria-describedby={errors.semester ? 'student-semester-error' : undefined}
              value={semester}
              onChange={(e) => {
                setSemester(e.target.value);
                setErrors((prev) => ({ ...prev, semester: undefined }));
              }}
              className="w-full px-3.5 py-2.5 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
            >
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
            {errors.semester && (
              <p id="student-semester-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.semester}</span>
              </p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="career-goal"
            className="block text-sm font-medium pp-text-secondary mb-1.5"
          >
            Career Goal or Exploration Focus <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
          </label>
          <input
            id="career-goal"
            type="text"
            required
            aria-required="true"
            aria-invalid={Boolean(errors.careerGoal)}
            aria-describedby={errors.careerGoal ? 'career-goal-error' : undefined}
            value={careerGoal}
            onChange={(e) => {
              setCareerGoal(e.target.value);
              setErrors((prev) => ({ ...prev, careerGoal: undefined }));
            }}
            placeholder="e.g., Prepare for summer SWE internships or explore AI engineering"
            className="w-full px-3.5 py-2.5 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
          />
          {errors.careerGoal && (
            <p id="career-goal-error" role="alert" className="mt-1.5 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{errors.careerGoal}</span>
            </p>
          )}
        </div>
      </div>

      {/* Interests section */}
      <div className="space-y-2.5 pt-2 border-t pp-divider">
        <label
          htmlFor="interests-input"
          className="block text-sm font-medium pp-text-secondary"
        >
          Technical &amp; Career Interests <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
        </label>
        <div className="flex gap-2">
          <input
            id="interests-input"
            type="text"
            aria-required="true"
            aria-invalid={Boolean(errors.interests)}
            aria-describedby={errors.interests ? 'interests-error' : undefined}
            value={interestInput}
            onChange={(e) => {
              setInterestInput(e.target.value);
              if (errors.interests) {
                setErrors((prev) => ({ ...prev, interests: undefined }));
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addInterest(interestInput);
              }
            }}
            placeholder="Type an interest (e.g., Web Development, Robotics) and press Add"
            className="flex-1 px-3.5 py-2 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
          />
          <button
            type="button"
            onClick={() => addInterest(interestInput)}
            aria-label="Add typed interest"
            className="px-4 py-2 text-sm font-medium rounded-lg border pp-btn-secondary transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        <div role="group" aria-label="Suggested interests" className="flex flex-wrap gap-2">
          {availableInterests.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => addInterest(item)}
              aria-label={`Add interest ${item}`}
              className="px-2.5 py-1.5 text-xs pp-text-secondary pp-surface-inset hover:bg-slate-200 dark:hover:bg-slate-800 border rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              + {item}
            </button>
          ))}
        </div>

        {interests.length > 0 && (
          <div role="group" aria-label="Selected interests" className="flex flex-wrap gap-2 pt-1">
            {interests.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setInterests((prev) => prev.filter((i) => i !== item));
                  setStatusAnnouncement(`Removed interest: ${item}`);
                }}
                aria-label={`Remove interest ${item}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-violet-500/15 dark:bg-violet-500/20 text-violet-900 dark:text-violet-100 border border-violet-500/35 rounded-md hover:bg-violet-500/25 transition-colors cursor-pointer"
              >
                <span>{item}</span>
                <X className="w-3.5 h-3.5 text-violet-700 dark:text-violet-300" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {errors.interests && (
          <p id="interests-error" role="alert" className="text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{errors.interests}</span>
          </p>
        )}
      </div>

      {/* Skills section */}
      <div className="space-y-2.5 pt-2 border-t pp-divider">
        <label
          htmlFor="skills-input"
          className="block text-sm font-medium pp-text-secondary"
        >
          Current Skills (even beginner level) <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
        </label>
        <div className="flex gap-2">
          <input
            id="skills-input"
            type="text"
            aria-required="true"
            aria-invalid={Boolean(errors.skills)}
            aria-describedby={errors.skills ? 'skills-error' : undefined}
            value={skillInput}
            onChange={(e) => {
              setSkillInput(e.target.value);
              if (errors.skills) {
                setErrors((prev) => ({ ...prev, skills: undefined }));
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addSkill(skillInput);
              }
            }}
            placeholder="Type a skill (e.g., Python, C, HTML, Excel) and press Add"
            className="flex-1 px-3.5 py-2 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
          />
          <button
            type="button"
            onClick={() => addSkill(skillInput)}
            aria-label="Add typed skill"
            className="px-4 py-2 text-sm font-medium rounded-lg border pp-btn-secondary transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>

        <div role="group" aria-label="Suggested skills" className="flex flex-wrap gap-2">
          {availableSkills.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => addSkill(item)}
              aria-label={`Add skill ${item}`}
              className="px-2.5 py-1.5 text-xs pp-text-secondary pp-surface-inset hover:bg-slate-200 dark:hover:bg-slate-800 border rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              + {item}
            </button>
          ))}
        </div>

        {skills.length > 0 && (
          <div role="group" aria-label="Selected skills" className="flex flex-wrap gap-2 pt-1">
            {skills.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setSkills((prev) => prev.filter((s) => s !== item));
                  setStatusAnnouncement(`Removed skill: ${item}`);
                }}
                aria-label={`Remove skill ${item}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-900 dark:text-indigo-100 border border-indigo-500/35 rounded-md hover:bg-indigo-500/25 transition-colors cursor-pointer"
              >
                <span>{item}</span>
                <X className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {errors.skills && (
          <p id="skills-error" role="alert" className="text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{errors.skills}</span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t pp-divider">
        <div>
          {mode === 'edit' && onResetDemo && !confirmReset && (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Account Progress</span>
            </button>
          )}
          {mode === 'edit' && onResetDemo && confirmReset && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-rose-700 dark:text-rose-300">Clear saved profile &amp; progress?</span>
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
                className="px-3 py-1.5 text-xs font-medium border pp-btn-secondary rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="px-4 py-2.5 text-sm font-medium border pp-btn-secondary rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
});
