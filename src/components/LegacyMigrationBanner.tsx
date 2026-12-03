import { useState } from 'react';
import { AlertCircle, ArrowRight, History, X } from 'lucide-react';
import type { LegacyOfferSummary } from '../utils/storage';

interface LegacyMigrationBannerProps {
  offer: LegacyOfferSummary;
  onImport: () => Promise<void>;
  onDismiss: () => void;
}

export function LegacyMigrationBanner({
  offer,
  onImport,
  onDismiss,
}: LegacyMigrationBannerProps) {
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summaryParts: string[] = [];
  if (offer.hasProfile && offer.state.profile?.name) {
    summaryParts.push(`profile (${offer.state.profile.name})`);
  }
  if (offer.careerCount > 0) {
    summaryParts.push(`${offer.careerCount} career recommendations`);
  }
  if (offer.projectCount > 0) {
    summaryParts.push(`${offer.projectCount} projects`);
  }
  if (offer.messageCount > 0) {
    summaryParts.push(`${offer.messageCount} chat messages`);
  }
  if (summaryParts.length === 0) {
    summaryParts.push(`${offer.goalCount} weekly goals`);
  }

  const handleConfirmImport = async () => {
    if (importing) return;
    setImporting(true);
    setError(null);
    try {
      await onImport();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not import previous browser progress.'
      );
      setImporting(false);
    }
  };

  return (
    <section
      aria-label="Import previous browser progress"
      className="rounded-xl border border-violet-500/40 pp-surface p-4 sm:p-5 space-y-3 shadow-xs"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center shrink-0 mt-0.5">
            <History className="w-4 h-4 text-violet-700 dark:text-violet-300" aria-hidden="true" />
          </div>
          <div className="space-y-1 min-w-0">
            <h2 className="text-sm font-semibold pp-text-primary">
              Previous local browser progress detected
            </h2>
            <p className="text-xs pp-text-secondary leading-relaxed">
              Found saved local PathPilot data ({summaryParts.join(', ')}). Would you like to safely import it into your current account? Existing browser data remains preserved.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={importing}
            onClick={onDismiss}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border pp-btn-secondary inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Skip</span>
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => void handleConfirmImport()}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>{importing ? 'Importing...' : 'Import Into Account'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </section>
  );
}
