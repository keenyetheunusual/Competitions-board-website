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
              ? 'bg-blue-600 text-white shadow-xs'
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
      className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200 dark:bg-[#132342] dark:border-slate-700/80"
    >
      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-pressed={!isDark}
        title="Switch to Light Mode"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
          !isDark
            ? 'bg-white text-brand-primary shadow-xs border border-slate-200/80'
            : 'text-slate-400 hover:text-slate-100'
        }`}
      >
        <Sun className={`w-3.5 h-3.5 ${!isDark ? 'text-amber-500' : ''}`} />
        <span className={showLabelsOnMobile ? 'inline' : 'hidden sm:inline'}>Light</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-pressed={isDark}
        title="Switch to Dark Mode"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
          isDark
            ? 'bg-blue-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Moon className={`w-3.5 h-3.5 ${isDark ? 'text-blue-100' : ''}`} />
        <span className={showLabelsOnMobile ? 'inline' : 'hidden sm:inline'}>Dark</span>
      </button>
    </div>
  );
};
