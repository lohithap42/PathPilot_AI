import { memo } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';

interface ThemeToggleProps {
  theme: ThemeMode;
  onChangeTheme: (next: ThemeMode) => void;
  compactOnMobile?: boolean;
}

export const ThemeToggle = memo(function ThemeToggle({
  theme,
  onChangeTheme,
  compactOnMobile = false,
}: ThemeToggleProps) {
  const isLight = theme === 'light';

  return (
    <div
      role="group"
      aria-label="Color theme mode"
      className="inline-flex items-center p-0.5 rounded-lg border pp-surface-inset shrink-0"
    >
      <button
        type="button"
        onClick={() => onChangeTheme('light')}
        aria-pressed={isLight}
        aria-label="Day Mode"
        title="Switch to Day Mode"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
          isLight
            ? 'bg-violet-600 text-white shadow-xs'
            : 'pp-text-muted hover:text-[var(--pp-text-primary)]'
        }`}
      >
        <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className={compactOnMobile ? 'hidden sm:inline' : ''}>Day Mode</span>
      </button>
      <button
        type="button"
        onClick={() => onChangeTheme('dark')}
        aria-pressed={!isLight}
        aria-label="Night Mode"
        title="Switch to Night Mode"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
          !isLight
            ? 'bg-violet-600 text-white shadow-xs'
            : 'pp-text-muted hover:text-[var(--pp-text-primary)]'
        }`}
      >
        <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className={compactOnMobile ? 'hidden sm:inline' : ''}>Night Mode</span>
      </button>
    </div>
  );
});
