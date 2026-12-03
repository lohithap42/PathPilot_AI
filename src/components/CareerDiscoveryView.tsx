import { memo, useCallback } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAbortableAction } from '../hooks/useAbortableAction';
import type { AppView, CareerPath, StudentProfile } from '../types';
import { discoverCareersApi } from '../utils/api';

interface CareerDiscoveryViewProps {
  profile: StudentProfile;
  careers: CareerPath[];
  selectedCareerId: string | null;
  onCareersDiscovered: (careers: CareerPath[]) => void;
  onSelectCareer: (careerId: string) => void;
  onNavigate: (view: AppView) => void;
}

export const CareerDiscoveryView = memo(function CareerDiscoveryView({
  profile,
  careers,
  selectedCareerId,
  onCareersDiscovered,
  onSelectCareer,
  onNavigate,
}: CareerDiscoveryViewProps) {
  const { loading, error, run } = useAbortableAction();

  const handleDiscover = useCallback(
    async (forceRefresh = careers.length > 0) => {
      const results = await run(
        (signal) =>
          discoverCareersApi(profile, {
            signal,
            useCache: true,
            forceRefresh,
          }),
        'Could not generate career recommendations.'
      );
      if (results) {
        onCareersDiscovered(results);
      }
    },
    [careers.length, profile, onCareersDiscovered, run]
  );

  const interestsLabel =
    Array.isArray(profile.interests) && profile.interests.length > 0
      ? profile.interests.join(', ')
      : 'general engineering';

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {loading ? 'Analyzing profile and generating 3 career recommendations...' : ''}
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight pp-text-primary">
            AI Career Discovery
          </h1>
          <p className="text-sm pp-text-muted">
            Gemini evaluates your {profile.branch} ({profile.year}
            {profile.semester ? ` · ${profile.semester}` : ''}) background, interests ({interestsLabel}), and skills to recommend 3 high-fit paths.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleDiscover(careers.length > 0)}
          disabled={loading}
          className="px-4 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-60 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {loading ? (
            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          )}
          <span>
            {loading
              ? 'Analyzing Profile...'
              : careers.length > 0
                ? 'Refresh 3 Career Paths'
                : 'Discover 3 Career Paths'}
          </span>
        </button>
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
            onClick={() => void handleDiscover(careers.length > 0)}
            className="px-3.5 py-1.5 text-xs font-medium text-rose-800 dark:text-rose-100 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {loading && (
        <div
          className="grid grid-cols-1 lg:grid-cols-3 gap-5"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <span className="sr-only">Analyzing your profile and generating 3 career paths...</span>
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-xl pp-surface border p-6 space-y-4 animate-pulse"
            >
              <div className="h-5 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-4 w-full bg-slate-200 dark:bg-slate-800/80 rounded" />
              <div className="h-24 w-full bg-slate-100 dark:bg-slate-800/60 rounded" />
              <div className="h-9 w-full bg-slate-200 dark:bg-slate-800 rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {!loading && careers.length === 0 && !error && (
        <div className="rounded-xl pp-surface border p-10 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 mx-auto rounded-xl bg-violet-500/12 dark:bg-violet-500/15 border border-violet-500/25 flex items-center justify-center">
            <Compass className="w-6 h-6 text-violet-700 dark:text-violet-300" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg font-semibold pp-text-primary">
              Ready to explore tailored engineering paths
            </h2>
            <p className="text-sm pp-text-muted">
              Click &ldquo;Discover 3 Career Paths&rdquo; to generate personalized recommendations based on your profile and see why each role fits you.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleDiscover(false)}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Discover 3 Career Paths</span>
          </button>
        </div>
      )}

      {!loading && careers.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          {careers.map((career) => {
            const isSelected = career.id === selectedCareerId;
            return (
              <article
                key={career.id}
                className={`rounded-xl p-6 flex flex-col justify-between space-y-5 border transition-colors shadow-xs ${
                  isSelected
                    ? 'pp-surface-active border-violet-500/70'
                    : 'pp-surface hover:border-slate-400 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-xs pp-text-muted">
                      <span className="whitespace-nowrap">Recommended Path</span>
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Active Target</span>
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold pp-text-primary">
                      {career.title}
                    </h2>
                    <p className="text-xs text-violet-700 dark:text-violet-300">{career.tagline}</p>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold pp-text-secondary">
                      Why it fits you
                    </h3>
                    <p className="text-sm pp-text-secondary leading-relaxed">
                      {career.matchReason}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold pp-text-secondary">
                      What you build &amp; do
                    </h3>
                    <p className="text-xs pp-text-muted leading-relaxed">
                      {career.dayInTheLife}
                    </p>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t pp-divider">
                    <p className="text-xs font-semibold pp-text-secondary">
                      Core Skills Required ({career.requiredSkills.length})
                    </p>
                    <p className="text-xs pp-text-muted leading-relaxed">
                      {career.requiredSkills.join(' · ')}
                    </p>
                  </div>

                  <div className="space-y-1 text-xs pp-text-muted">
                    <p>
                      <span className="pp-text-secondary font-medium">Timeline:</span>{' '}
                      {career.typicalTimeline}
                    </p>
                    <p>
                      <span className="pp-text-secondary font-medium">Entry roles:</span>{' '}
                      {career.entryRoles.join(', ')}
                    </p>
                    <p>
                      <span className="pp-text-secondary font-medium">Outlook:</span>{' '}
                      {career.growthOutlook}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t pp-divider flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCareer(career.id)}
                    aria-pressed={isSelected}
                    aria-label={
                      isSelected
                        ? `${career.title} selected as target career`
                        : `Set ${career.title} as target career`
                    }
                    className={`flex-1 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-emerald-600/15 dark:bg-emerald-600/20 text-emerald-800 dark:text-emerald-300 border border-emerald-500/40'
                        : 'bg-violet-600 hover:bg-violet-500 text-white'
                    }`}
                  >
                    {isSelected ? 'Selected as Target Career' : 'Set as Target Career'}
                  </button>
                  {isSelected && (
                    <button
                      type="button"
                      onClick={() => onNavigate('skills')}
                      aria-label={`Analyze skill gap for ${career.title}`}
                      className="px-3 py-2 text-xs font-medium border pp-btn-secondary rounded-lg inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <span>Skill Gap</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
});
