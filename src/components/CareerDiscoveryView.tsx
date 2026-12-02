import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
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

export function CareerDiscoveryView({
  profile,
  careers,
  selectedCareerId,
  onCareersDiscovered,
  onSelectCareer,
  onNavigate,
}: CareerDiscoveryViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDiscover = async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await discoverCareersApi(profile);
      onCareersDiscovered(results);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate career recommendations.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            AI Career Discovery
          </h1>
          <p className="text-sm text-slate-400">
            Gemini evaluates your {profile.branch} background, interests ({profile.interests.join(', ')}), and skills to recommend 3 high-fit paths.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDiscover}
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
          className="rounded-xl bg-rose-950/40 border border-rose-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 text-sm text-rose-200">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleDiscover}
            className="px-3.5 py-1.5 text-xs font-medium text-rose-100 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5" aria-busy="true">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="rounded-xl bg-[#11182C] border border-slate-800/90 p-6 space-y-4 animate-pulse"
            >
              <div className="h-5 w-2/3 bg-slate-800 rounded" />
              <div className="h-4 w-full bg-slate-800/80 rounded" />
              <div className="h-24 w-full bg-slate-800/60 rounded" />
              <div className="h-9 w-full bg-slate-800 rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {!loading && careers.length === 0 && !error && (
        <div className="rounded-xl bg-[#11182C] border border-slate-800/90 p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center">
            <Compass className="w-6 h-6 text-violet-300" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="text-lg font-semibold text-slate-100">
              Ready to explore tailored engineering paths
            </h2>
            <p className="text-sm text-slate-400">
              Click &ldquo;Discover 3 Career Paths&rdquo; to generate personalized recommendations based on your profile and see why each role fits you.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDiscover}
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
                className={`rounded-xl p-6 flex flex-col justify-between space-y-5 border transition-colors ${
                  isSelected
                    ? 'bg-[#151D38] border-violet-500/70'
                    : 'bg-[#11182C] border-slate-800/90 hover:border-slate-700'
                }`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                      <span className="whitespace-nowrap">Recommended Path</span>
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Active Target</span>
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-slate-50">
                      {career.title}
                    </h2>
                    <p className="text-xs text-violet-300">{career.tagline}</p>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-slate-300">
                      Why it fits you
                    </h3>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {career.matchReason}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-xs font-semibold text-slate-300">
                      What you build &amp; do
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {career.dayInTheLife}
                    </p>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                    <p className="text-xs font-semibold text-slate-300">
                      Core Skills Required ({career.requiredSkills.length})
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {career.requiredSkills.join(' · ')}
                    </p>
                  </div>

                  <div className="space-y-1 text-xs text-slate-400">
                    <p>
                      <span className="text-slate-300 font-medium">Timeline:</span>{' '}
                      {career.typicalTimeline}
                    </p>
                    <p>
                      <span className="text-slate-300 font-medium">Entry roles:</span>{' '}
                      {career.entryRoles.join(', ')}
                    </p>
                    <p>
                      <span className="text-slate-300 font-medium">Outlook:</span>{' '}
                      {career.growthOutlook}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectCareer(career.id)}
                    className={`flex-1 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-violet-600 hover:bg-violet-500 text-white'
                    }`}
                  >
                    {isSelected ? 'Selected as Target Career' : 'Set as Target Career'}
                  </button>
                  {isSelected && (
                    <button
                      type="button"
                      onClick={() => onNavigate('skills')}
                      className="px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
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
}
