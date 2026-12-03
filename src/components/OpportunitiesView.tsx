import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Info,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { SEED_OPPORTUNITIES } from '../data/opportunities';
import type {
  Opportunity,
  OpportunityCategory,
  OpportunityMatchResult,
  OpportunityTrackingStatus,
  OpportunityVerification,
  StudentProfile,
} from '../types';
import {
  createUniqueId,
  evaluateOpportunityMatch,
  filterOpportunities,
  isOpportunityCategory,
  isOpportunityTrackingStatus,
  sanitizeSafeExternalUrl,
} from '../utils/careerLogic';

interface OpportunitiesViewProps {
  profile: StudentProfile;
  demonstratedSkills: string[];
  customOpportunities: Opportunity[];
  statuses: Record<string, OpportunityTrackingStatus>;
  onUpdateStatus: (id: string, status: OpportunityTrackingStatus) => void;
  onAddCustomOpportunity: (opportunity: Opportunity) => void;
}

const CATEGORIES: Array<'All' | OpportunityCategory> = [
  'All',
  'Hackathon',
  'Internship',
  'Scholarship',
  'Certification',
];

const OPPORTUNITY_SECTIONS: Array<{
  category: OpportunityCategory;
  heading: string;
  subtitle: string;
}> = [
  {
    category: 'Hackathon',
    heading: 'Hackathons',
    subtitle: 'Beginner-friendly sprints, campus build-a-thons, and global hack weeks.',
  },
  {
    category: 'Internship',
    heading: 'Internships',
    subtitle: 'Open-source fellowships and early-career engineering internships.',
  },
  {
    category: 'Scholarship',
    heading: 'Scholarships',
    subtitle: 'Student stipends, travel grants, and training scholarships.',
  },
  {
    category: 'Certification',
    heading: 'Certifications',
    subtitle: 'Student developer packs and foundational industry credentials.',
  },
];

export const OpportunitiesView = memo(function OpportunitiesView({
  profile,
  demonstratedSkills,
  customOpportunities,
  statuses,
  onUpdateStatus,
  onAddCustomOpportunity,
}: OpportunitiesViewProps) {
  const [category, setCategory] = useState<'All' | OpportunityCategory>('All');
  const [verification, setVerification] = useState<'all' | OpportunityVerification>('all');
  const [sortByBestFit, setSortByBestFit] = useState(false);
  const [query, setQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [newCategory, setNewCategory] = useState<OpportunityCategory>('Hackathon');
  const [deadlineLabel, setDeadlineLabel] = useState('');
  const [eligibility, setEligibility] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [oppAnnouncement, setOppAnnouncement] = useState('');
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const orgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (showAddForm) {
      titleInputRef.current?.focus();
    }
  }, [showAddForm]);

  const opportunities = useMemo(
    () => [...customOpportunities, ...SEED_OPPORTUNITIES],
    [customOpportunities]
  );

  const matchMap = useMemo(() => {
    const map = new Map<string, OpportunityMatchResult>();
    for (let i = 0; i < opportunities.length; i++) {
      const opp = opportunities[i];
      map.set(opp.id, evaluateOpportunityMatch(opp, profile, demonstratedSkills));
    }
    return map;
  }, [opportunities, profile, demonstratedSkills]);

  const filtered = useMemo(() => {
    const base = filterOpportunities(opportunities, {
      category,
      verification,
      query,
    });
    if (!sortByBestFit) return base;
    return [...base].sort((a, b) => {
      const scoreA = matchMap.get(a.id)?.matchPercent ?? 0;
      const scoreB = matchMap.get(b.id)?.matchPercent ?? 0;
      return scoreB - scoreA;
    });
  }, [opportunities, category, verification, query, sortByBestFit, matchMap]);

  const { verifiedCount, sampleCount } = useMemo(() => {
    let verified = 0;
    let sample = 0;
    for (let i = 0; i < opportunities.length; i++) {
      if (opportunities[i].verification === 'verified') {
        verified += 1;
      } else {
        sample += 1;
      }
    }
    return { verifiedCount: verified, sampleCount: sample };
  }, [opportunities]);

  const groupedSections = useMemo(() => {
    if (category !== 'All') return [];
    return OPPORTUNITY_SECTIONS.map((section) => ({
      section,
      items: filtered.filter((item) => item.category === section.category),
    })).filter((entry) => entry.items.length > 0);
  }, [category, filtered]);

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    const safeTitle = title.trim().slice(0, 200);
    const safeOrg = organization.trim().slice(0, 160);
    if (!safeTitle || !safeOrg) {
      setFormError('Please provide both an opportunity title and organization.');
      if (!safeTitle) {
        titleInputRef.current?.focus();
      } else {
        orgInputRef.current?.focus();
      }
      return;
    }
    const newOpp: Opportunity = {
      id: createUniqueId('custom'),
      title: safeTitle,
      organization: safeOrg,
      category: newCategory,
      verification: 'sample',
      verificationNote: 'Student-added entry · Saved to your account',
      deadlineLabel: deadlineLabel.trim().slice(0, 120) || 'Upcoming',
      eligibility: eligibility.trim().slice(0, 240) || 'Check official listing',
      description:
        description.trim().slice(0, 600) ||
        'Custom student-tracked opportunity.',
      tags: ['Custom Entry', newCategory],
      isCustom: true,
    };
    onAddCustomOpportunity(newOpp);
    setOppAnnouncement(`Added ${safeTitle} to your Opportunity Tracker.`);
    setTitle('');
    setOrganization('');
    setDeadlineLabel('');
    setEligibility('');
    setDescription('');
    setFormError('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {oppAnnouncement}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight pp-text-primary">
            Opportunity Tracker
          </h1>
          <p className="text-sm pp-text-muted">
            Verified student programs ({verifiedCount}) and clearly labeled sample templates ({sampleCount}) for hackathons, internships, certifications, and scholarships.
          </p>
        </div>

        <button
          type="button"
          aria-expanded={showAddForm}
          aria-controls="add-opportunity-form"
          onClick={() => {
            setShowAddForm((prev) => !prev);
            setFormError('');
          }}
          className="self-start sm:self-auto px-4 py-2 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showAddForm ? (
            <X className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Plus className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{showAddForm ? 'Close Form' : 'Add Opportunity'}</span>
        </button>
      </div>

      {showAddForm && (
        <form
          id="add-opportunity-form"
          onSubmit={handleAddSubmit}
          noValidate
          className="rounded-xl pp-surface border border-violet-500/40 p-6 space-y-4 shadow-xs"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold pp-text-primary">
              Track a Campus or Personal Opportunity
            </h2>
            <p className="text-xs pp-text-muted">
              Fields marked with <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span> are required.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="opp-title" className="block text-xs font-medium pp-text-secondary mb-1">
                Opportunity Title <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
              </label>
              <input
                ref={titleInputRef}
                id="opp-title"
                type="text"
                required
                aria-required="true"
                aria-invalid={Boolean(formError && !title.trim())}
                aria-describedby={formError && !title.trim() ? 'opp-form-error' : undefined}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="e.g., Campus Winter Hack"
                className="w-full px-3 py-2 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
              />
            </div>
            <div>
              <label htmlFor="opp-org" className="block text-xs font-medium pp-text-secondary mb-1">
                Organization <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">*</span>
              </label>
              <input
                ref={orgInputRef}
                id="opp-org"
                type="text"
                required
                aria-required="true"
                aria-invalid={Boolean(formError && !organization.trim())}
                aria-describedby={formError && !organization.trim() ? 'opp-form-error' : undefined}
                value={organization}
                onChange={(e) => {
                  setOrganization(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="e.g., IEEE Student Branch"
                className="w-full px-3 py-2 text-sm border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
              />
            </div>
            <div>
              <label htmlFor="opp-category" className="block text-xs font-medium pp-text-secondary mb-1">
                Category
              </label>
              <select
                id="opp-category"
                value={newCategory}
                onChange={(e) => {
                  if (isOpportunityCategory(e.target.value)) {
                    setNewCategory(e.target.value);
                  }
                }}
                className="w-full px-3 py-2 text-sm border pp-input rounded-lg"
              >
                <option value="Hackathon">Hackathon</option>
                <option value="Internship">Internship</option>
                <option value="Certification">Certification</option>
                <option value="Scholarship">Scholarship</option>
              </select>
            </div>
            <div>
              <label htmlFor="opp-deadline" className="block text-xs font-medium pp-text-secondary mb-1">
                Deadline / Window
              </label>
              <input
                id="opp-deadline"
                type="text"
                value={deadlineLabel}
                onChange={(e) => setDeadlineLabel(e.target.value)}
                placeholder="e.g., Jan 20, 2027"
                className="w-full px-3 py-2 text-sm border pp-input rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="opp-eligibility" className="block text-xs font-medium pp-text-secondary mb-1">
                Eligibility
              </label>
              <input
                id="opp-eligibility"
                type="text"
                value={eligibility}
                onChange={(e) => setEligibility(e.target.value)}
                placeholder="e.g., 1st & 2nd Year Students"
                className="w-full px-3 py-2 text-sm border pp-input rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="opp-desc" className="block text-xs font-medium pp-text-secondary mb-1">
                Notes
              </label>
              <input
                id="opp-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short summary or team requirements"
                className="w-full px-3 py-2 text-sm border pp-input rounded-lg"
              />
            </div>
          </div>
          {formError && (
            <p id="opp-form-error" role="alert" className="text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg cursor-pointer"
            >
              Save to Tracker
            </button>
          </div>
        </form>
      )}

      {/* Search and Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter opportunities by category"
          className="inline-flex items-center gap-1 p-1 pp-surface border rounded-lg overflow-x-auto max-w-full flex-nowrap shrink-0"
        >
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={category === cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                category === cat
                  ? 'bg-violet-600 text-white'
                  : 'pp-text-muted hover:text-[var(--pp-text-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div
            role="group"
            aria-label="Filter by verification type"
            className="inline-flex items-center gap-1 p-1 pp-surface border rounded-lg overflow-x-auto max-w-full flex-nowrap"
          >
            <button
              type="button"
              aria-pressed={verification === 'all'}
              onClick={() => setVerification('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                verification === 'all'
                  ? 'bg-slate-200 dark:bg-slate-800 pp-text-primary'
                  : 'pp-text-muted hover:text-[var(--pp-text-primary)]'
              }`}
            >
              All Sources
            </button>
            <button
              type="button"
              aria-pressed={verification === 'verified'}
              onClick={() => setVerification('verified')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                verification === 'verified'
                  ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                  : 'pp-text-muted hover:text-[var(--pp-text-primary)]'
              }`}
            >
              Verified Official
            </button>
            <button
              type="button"
              aria-pressed={verification === 'sample'}
              onClick={() => setVerification('sample')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                verification === 'sample'
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                  : 'pp-text-muted hover:text-[var(--pp-text-primary)]'
              }`}
            >
              Sample Entries
            </button>
          </div>

          <button
            type="button"
            aria-pressed={sortByBestFit}
            onClick={() => setSortByBestFit((prev) => !prev)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              sortByBestFit
                ? 'bg-violet-600/15 dark:bg-violet-600/25 text-violet-900 dark:text-violet-100 border-violet-500/50'
                : 'pp-surface pp-text-secondary hover:text-[var(--pp-text-primary)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-violet-700 dark:text-violet-300" aria-hidden="true" />
            <span>Best Fit First</span>
          </button>

          <div className="relative flex-1 sm:flex-initial min-w-[200px]">
            <Search
              className="w-4 h-4 pp-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="opp-search" className="sr-only">
              Search opportunities
            </label>
            <input
              id="opp-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search programs or skills..."
              className="w-full sm:w-56 pl-9 pr-3 py-2 text-xs border pp-surface pp-text-primary placeholder:text-[var(--pp-text-muted)] rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl pp-surface border p-10 text-center space-y-2 shadow-xs">
          <p className="text-base font-medium pp-text-primary">
            No matching opportunities found
          </p>
          <p className="text-sm pp-text-muted">
            Try clearing your search query or switching to All Sources.
          </p>
        </div>
      ) : category === 'All' ? (
        <div className="space-y-8">
          {groupedSections.map(({ section, items }) => (
            <section
              key={section.category}
              aria-labelledby={`opp-section-${section.category}`}
              className="space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b pp-divider pb-2.5">
                <div>
                  <h2
                    id={`opp-section-${section.category}`}
                    className="text-lg font-bold pp-text-primary"
                  >
                    {section.heading}
                  </h2>
                  <p className="text-xs pp-text-muted">{section.subtitle}</p>
                </div>
                <span className="text-xs font-mono tabular-nums text-violet-700 dark:text-violet-300 shrink-0">
                  {items.length} {items.length === 1 ? 'listing' : 'listings'}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                {items.map((item) => (
                  <OpportunityCard
                    key={item.id}
                    item={item}
                    match={matchMap.get(item.id)}
                    currentStatus={statuses[item.id] ?? 'none'}
                    onUpdateStatus={onUpdateStatus}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {filtered.map((item) => (
            <OpportunityCard
              key={item.id}
              item={item}
              match={matchMap.get(item.id)}
              currentStatus={statuses[item.id] ?? 'none'}
              onUpdateStatus={onUpdateStatus}
            />
          ))}
        </div>
      )}
    </div>
  );
});

const OpportunityCard = memo(function OpportunityCard({
  item,
  match,
  currentStatus,
  onUpdateStatus,
}: {
  item: Opportunity;
  match?: OpportunityMatchResult;
  currentStatus: OpportunityTrackingStatus;
  onUpdateStatus: (id: string, status: OpportunityTrackingStatus) => void;
}) {
  const isVerified = item.verification === 'verified';
  const safeUrl = useMemo(() => sanitizeSafeExternalUrl(item.url), [item.url]);

  const matchTone =
    match?.status === 'eligible'
      ? 'text-emerald-700 dark:text-emerald-300'
      : match?.status === 'partial'
        ? 'text-indigo-700 dark:text-indigo-200'
        : 'text-amber-700 dark:text-amber-300';

  return (
    <article className="rounded-xl pp-surface border p-6 flex flex-col justify-between space-y-4 shadow-xs">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="pp-text-muted">
            {item.category} · {item.deadlineLabel}
          </span>
          {isVerified ? (
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Verified Official</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300 shrink-0">
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sample Entry</span>
            </span>
          )}
        </div>

        <div>
          <h3 className="text-base font-bold pp-text-primary">{item.title}</h3>
          <p className="text-xs text-violet-700 dark:text-violet-300 mt-0.5">{item.organization}</p>
        </div>

        <p className="text-sm pp-text-secondary leading-relaxed">
          {item.description}
        </p>

        {match && (
          <div className="rounded-lg pp-surface-inset border p-3 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 font-semibold ${matchTone}`}>
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{match.statusLabel}</span>
              </span>
              <span className="font-mono tabular-nums pp-text-secondary">
                {match.matchPercent}% match
              </span>
            </div>
            <p className="pp-text-muted">{match.qualificationNotes}</p>
            {match.matchedSkills.length > 0 && (
              <p className="text-emerald-700 dark:text-emerald-300">
                <span className="font-medium">Matched skills:</span>{' '}
                {match.matchedSkills.join(', ')}
              </p>
            )}
            {match.missingRequirements.length > 0 && (
              <p className="text-amber-700 dark:text-amber-300">
                <span className="font-medium">Missing requirements:</span>{' '}
                {match.missingRequirements.join(' · ')}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1 text-xs pp-text-muted pt-2 border-t pp-divider">
          <p>
            <span className="pp-text-secondary font-medium">Eligibility:</span>{' '}
            {item.eligibility}
          </p>
          <p>{item.verificationNote}</p>
        </div>
      </div>

      <div className="pt-3 border-t pp-divider flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label htmlFor={`opp-status-${item.id}`} className="sr-only">
            Status for {item.title}
          </label>
          <select
            id={`opp-status-${item.id}`}
            value={currentStatus}
            onChange={(e) => {
              if (isOpportunityTrackingStatus(e.target.value)) {
                onUpdateStatus(item.id, e.target.value);
              }
            }}
            className="px-3 py-1.5 text-xs font-medium border pp-input rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500 cursor-pointer"
          >
            <option value="none">Not Tracked</option>
            <option value="saved">Saved</option>
            <option value="applied">Applied</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        {safeUrl ? (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Official program for ${item.title} (opens in a new tab)`}
            className="inline-flex items-center gap-1.5 px-2 py-1 -my-1 -mr-2 rounded-md text-xs font-medium text-violet-700 dark:text-violet-300 hover:underline whitespace-nowrap"
          >
            <span>Official Program</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        ) : (
          <span className="text-xs pp-text-muted">Local Template</span>
        )}
      </div>
    </article>
  );
});
