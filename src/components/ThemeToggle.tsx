import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleProps {
  variant?: 'header' | 'admin-banner';
  showLabelsOnMobile?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  variant = 'header',
  showLabelsOnMobile = false,
}) => {
  const { theme, setTheme } = useTheme();
  const isDark = theme === 'dark';

  if (variant === 'admin-banner') {
    return (
      <div
        role="group"
        aria-label="Colour theme"
        className="inline-flex items-center p-0.5 rounded-lg bg-white/10 border border-white/15"
      >
        <button
          type="button"
          onClick={() => setTheme('light')}
          aria-pressed={!isDark}
          title="Switch to Light Mode"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
            !isDark
              ? 'bg-white text-brand-primary shadow-xs'
              : 'text-blue-100/90 hover:text-white'
          }`}
        >
          <Sun className={`w-3.5 h-3.5 ${!isDark ? 'text-amber-500' : ''}`} />
          <span>Light</span>
        </button>
        <button
          type="button"
          onClick={() => setTheme('dark')}
          aria-pressed={isDark}
          title="Switch to Dark Mode"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
            isDark
              ? 'bg-blue-500 text-slate-950 shadow-xs'
              : 'text-blue-100/90 hover:text-white'
          }`}
        >
          <Moon className={`w-3.5 h-3.5 ${isDark ? 'text-blue-100' : ''}`} />
          <span>Dark</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Colour theme"
      className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-ink-sunken"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={!isDark}
        title="Switch to Light Mode"
        className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded text-xs font-medium transition-colors duration-200 cursor-pointer ${
          !isDark
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-500 hover:text-slate-200'
        }`}
      >
        <Sun className={`w-3.5 h-3.5 ${!isDark ? 'text-blue-600' : ''}`} />
        <span className={showLabelsOnMobile ? 'inline' : 'hidden lg:inline'}>Light</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={isDark}
        title="Switch to Dark Mode"
        className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded text-xs font-medium transition-colors duration-200 cursor-pointer ${
          isDark
            ? 'bg-ink-inset text-slate-100'
            : 'text-slate-500 hover:text-slate-900'
        }`}
      >
        <Moon className={`w-3.5 h-3.5 ${isDark ? 'text-blue-400' : ''}`} />
        <span className={showLabelsOnMobile ? 'inline' : 'hidden lg:inline'}>Dark</span>
      </button>
    </div>
  );
};
