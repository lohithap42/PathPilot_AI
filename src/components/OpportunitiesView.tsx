import { useState, type FormEvent } from 'react';
import {
  ExternalLink,
  Info,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  Opportunity,
  OpportunityCategory,
  OpportunityTrackingStatus,
  OpportunityVerification,
} from '../types';
import { filterOpportunities } from '../utils/careerLogic';

interface OpportunitiesViewProps {
  opportunities: Opportunity[];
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

export function OpportunitiesView({
  opportunities,
  statuses,
  onUpdateStatus,
  onAddCustomOpportunity,
}: OpportunitiesViewProps) {
  const [category, setCategory] = useState<'All' | OpportunityCategory>('All');
  const [verification, setVerification] = useState<'all' | OpportunityVerification>('all');
  const [query, setQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [newCategory, setNewCategory] = useState<OpportunityCategory>('Hackathon');
  const [deadlineLabel, setDeadlineLabel] = useState('');
  const [eligibility, setEligibility] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const filtered = filterOpportunities(opportunities, {
    category,
    verification,
    query,
  });

  const verifiedCount = opportunities.filter(
    (o) => o.verification === 'verified'
  ).length;
  const sampleCount = opportunities.filter(
    (o) => o.verification === 'sample'
  ).length;

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !organization.trim()) {
      setFormError('Please provide both an opportunity title and organization.');
      return;
    }
    const newOpp: Opportunity = {
      id: `custom-${Date.now()}`,
      title: title.trim(),
      organization: organization.trim(),
      category: newCategory,
      verification: 'sample',
      verificationNote: 'Student-added entry · Tracked locally in your browser',
      deadlineLabel: deadlineLabel.trim() || 'Upcoming',
      eligibility: eligibility.trim() || 'Check official listing',
      description:
        description.trim() || 'Custom student-tracked opportunity.',
      tags: ['Custom Entry', newCategory],
      isCustom: true,
    };
    onAddCustomOpportunity(newOpp);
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            Opportunity Tracker
          </h1>
          <p className="text-sm text-slate-400">
            Verified student programs ({verifiedCount}) and clearly labeled sample templates ({sampleCount}) for hackathons, internships, certifications, and scholarships.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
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
          onSubmit={handleAddSubmit}
          className="rounded-xl bg-[#11182C] border border-violet-500/40 p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-100">
            Track a Campus or Personal Opportunity
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="opp-title" className="block text-xs font-medium text-slate-300 mb-1">
                Opportunity Title
              </label>
              <input
                id="opp-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Campus Winter Hack"
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-slate-700 rounded-lg text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="opp-org" className="block text-xs font-medium text-slate-300 mb-1">
                Organization
              </label>
              <input
                id="opp-org"
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g., IEEE Student Branch"
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-slate-700 rounded-lg text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="opp-category" className="block text-xs font-medium text-slate-300 mb-1">
                Category
              </label>
              <select
                id="opp-category"
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as OpportunityCategory)
                }
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-slate-700 rounded-lg text-slate-100"
              >
                <option value="Hackathon">Hackathon</option>
                <option value="Internship">Internship</option>
                <option value="Certification">Certification</option>
                <option value="Scholarship">Scholarship</option>
              </select>
            </div>
            <div>
              <label htmlFor="opp-deadline" className="block text-xs font-medium text-slate-300 mb-1">
                Deadline / Window
              </label>
              <input
                id="opp-deadline"
                type="text"
                value={deadlineLabel}
                onChange={(e) => setDeadlineLabel(e.target.value)}
                placeholder="e.g., Jan 20, 2027"
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-slate-700 rounded-lg text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="opp-eligibility" className="block text-xs font-medium text-slate-300 mb-1">
                Eligibility
              </label>
              <input
                id="opp-eligibility"
                type="text"
                value={eligibility}
                onChange={(e) => setEligibility(e.target.value)}
                placeholder="e.g., 1st & 2nd Year Students"
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-slate-700 rounded-lg text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="opp-desc" className="block text-xs font-medium text-slate-300 mb-1">
                Notes
              </label>
              <input
                id="opp-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short summary or team requirements"
                className="w-full px-3 py-2 text-sm bg-[#0B1120] border border-slate-700 rounded-lg text-slate-100"
              />
            </div>
          </div>
          {formError && <p className="text-xs text-rose-400">{formError}</p>}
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
          className="inline-flex items-center gap-1 p-1 bg-[#11182C] border border-slate-800/90 rounded-lg overflow-x-auto max-w-full flex-nowrap shrink-0"
        >
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                category === cat
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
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
            className="inline-flex items-center gap-1 p-1 bg-[#11182C] border border-slate-800/90 rounded-lg overflow-x-auto max-w-full flex-nowrap"
          >
            <button
              type="button"
              onClick={() => setVerification('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                verification === 'all'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              All Sources
            </button>
            <button
              type="button"
              onClick={() => setVerification('verified')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                verification === 'verified'
                  ? 'bg-emerald-600/25 text-emerald-200'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Verified Official
            </button>
            <button
              type="button"
              onClick={() => setVerification('sample')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                verification === 'sample'
                  ? 'bg-amber-600/25 text-amber-200'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Sample Entries
            </button>
          </div>

          <div className="relative flex-1 sm:flex-initial min-w-[200px]">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
              className="w-full sm:w-56 pl-9 pr-3 py-2 text-xs bg-[#11182C] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl bg-[#11182C] border border-slate-800/90 p-10 text-center space-y-2">
          <p className="text-base font-medium text-slate-200">
            No matching opportunities found
          </p>
          <p className="text-sm text-slate-400">
            Try clearing your search query or switching to All Sources.
          </p>
        </div>
      ) : category === 'All' ? (
        <div className="space-y-8">
          {OPPORTUNITY_SECTIONS.map((section) => {
            const sectionItems = filtered.filter(
              (item) => item.category === section.category
            );
            if (sectionItems.length === 0) return null;

            return (
              <section
                key={section.category}
                aria-labelledby={`opp-section-${section.category}`}
                className="space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b border-slate-800/80 pb-2.5">
                  <div>
                    <h2
                      id={`opp-section-${section.category}`}
                      className="text-lg font-bold text-slate-100"
                    >
                      {section.heading}
                    </h2>
                    <p className="text-xs text-slate-400">{section.subtitle}</p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-violet-300 shrink-0">
                    {sectionItems.length}{' '}
                    {sectionItems.length === 1 ? 'listing' : 'listings'}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                  {sectionItems.map((item) => renderOpportunityCard(item, statuses[item.id] ?? 'none', onUpdateStatus))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {filtered.map((item) =>
            renderOpportunityCard(item, statuses[item.id] ?? 'none', onUpdateStatus)
          )}
        </div>
      )}
    </div>
  );
}

function renderOpportunityCard(
  item: Opportunity,
  currentStatus: OpportunityTrackingStatus,
  onUpdateStatus: (id: string, status: OpportunityTrackingStatus) => void
) {
  const isVerified = item.verification === 'verified';

  return (
    <article
      key={item.id}
      className="rounded-xl bg-[#11182C] border border-slate-800/90 p-6 flex flex-col justify-between space-y-4"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-slate-400">
            {item.category} · {item.deadlineLabel}
          </span>
          {isVerified ? (
            <span className="inline-flex items-center gap-1 font-medium text-emerald-400 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Verified Official</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-medium text-amber-300 shrink-0">
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sample Entry</span>
            </span>
          )}
        </div>

        <div>
          <h3 className="text-base font-bold text-slate-50">{item.title}</h3>
          <p className="text-xs text-violet-300 mt-0.5">{item.organization}</p>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          {item.description}
        </p>

        <div className="space-y-1 text-xs text-slate-400 pt-2 border-t border-slate-800/80">
          <p>
            <span className="text-slate-300 font-medium">Eligibility:</span>{' '}
            {item.eligibility}
          </p>
          <p>{item.verificationNote}</p>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label htmlFor={`opp-status-${item.id}`} className="sr-only">
            Status for {item.title}
          </label>
          <select
            id={`opp-status-${item.id}`}
            value={currentStatus}
            onChange={(e) =>
              onUpdateStatus(
                item.id,
                e.target.value as OpportunityTrackingStatus
              )
            }
            className="px-3 py-1.5 text-xs font-medium bg-[#0B1120] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-violet-500 cursor-pointer"
          >
            <option value="none">Not Tracked</option>
            <option value="saved">Saved</option>
            <option value="applied">Applied</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300 hover:text-violet-200 whitespace-nowrap"
          >
            <span>Official Program</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        ) : (
          <span className="text-xs text-slate-500">Local Template</span>
        )}
      </div>
    </article>
  );
}
