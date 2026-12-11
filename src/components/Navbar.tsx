import React, { useState } from 'react';
import { ViewMode } from '../types/competition';
import { Menu, X, Scale } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

interface NavbarProps {
  currentView: ViewMode;
  onNavigate: (view: ViewMode) => void;
  totalCompetitionsCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  totalCompetitionsCount,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: ViewMode; label: string; badge?: number }[] = [
    { id: 'dashboard', label: 'Overview' },
    { id: 'competitions', label: 'Competitions', badge: totalCompetitionsCount },
    { id: 'calendar', label: 'Calendar' },
  ];

  const isItemActive = (id: ViewMode) =>
    currentView === id || (id === 'competitions' && currentView === 'details');

  const handleNavClick = (view: ViewMode) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/85 dark:bg-ink-base/85 backdrop-blur-md border-b border-slate-200 dark:border-white/[0.07] transition-colors duration-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:px-3 focus:py-2 focus:rounded focus:bg-blue-600 focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to content
      </a>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-10">
            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-2.5 cursor-pointer group select-none"
              aria-label="Team Uniuyo Competitions Hub, go to overview"
            >
              <span className="w-8 h-8 rounded-md bg-blue-500 flex items-center justify-center text-slate-950 transition-transform duration-200 group-hover:-rotate-6">
                <Scale className="w-[18px] h-[18px]" strokeWidth={2.25} />
              </span>
              <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Team Uniuyo
                <span className="hidden sm:inline text-slate-400 dark:text-slate-500 font-medium"> / Competitions</span>
              </span>
            </button>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const active = isItemActive(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative inline-flex items-center gap-2 px-3 h-16 text-sm font-medium transition-colors duration-200 cursor-pointer ${
                      active
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="font-mono tabular text-[11px] px-1.5 py-px rounded bg-slate-100 dark:bg-ink-inset text-slate-500 dark:text-slate-400">
                        {item.badge}
                      </span>
                    )}
                    <span
                      aria-hidden="true"
                      className={`absolute left-3 right-3 bottom-0 h-0.5 rounded-full bg-blue-500 transition-transform duration-300 origin-left ${
                        active ? 'scale-x-100' : 'scale-x-0'
                      }`}
                    />
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle variant="header" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-md text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-ink-inset transition-colors"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-white/[0.07] bg-white dark:bg-ink-base px-4 pt-2 pb-4 space-y-1 animate-fadeIn">
          {navItems.map((item) => {
            const active = isItemActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  active
                    ? 'bg-slate-100 dark:bg-ink-inset text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-ink-raised'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className={`w-1 h-4 rounded-full ${active ? 'bg-blue-500' : 'bg-transparent'}`} />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="font-mono tabular text-xs text-slate-500 dark:text-slate-400">{item.badge}</span>
                )}
              </button>
            );
          })}
          <div className="pt-3 mt-2 border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between px-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Appearance</span>
            <ThemeToggle variant="header" showLabelsOnMobile />
          </div>
        </div>
      )}
    </header>
  );
};
