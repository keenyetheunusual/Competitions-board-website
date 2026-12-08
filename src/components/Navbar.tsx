import React, { useState } from 'react';
import { ViewMode } from '../types/competition';
import { LayoutDashboard, Trophy, Calendar as CalendarIcon, Menu, X, School } from 'lucide-react';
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

  const navItems = [
    {
      id: 'dashboard' as ViewMode,
      label: 'Dashboard',
      icon: LayoutDashboard,
    },
    {
      id: 'competitions' as ViewMode,
      label: 'All Competitions',
      icon: Trophy,
      badge: totalCompetitionsCount,
    },
    {
      id: 'calendar' as ViewMode,
      label: 'Calendar',
      icon: CalendarIcon,
    },
  ];

  const handleNavClick = (view: ViewMode) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white dark:bg-[#0B1730] border-b border-brand-light/40 dark:border-slate-800 shadow-xs transition-colors duration-200">
      {/* Top institutional strip */}
      <div
        aria-hidden="true"
        className="bg-brand-strip dark:bg-[#050D1D] py-1.5 px-4 sm:px-6 min-h-[28px]"
      />

      {/* Main navigation container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-18">
          {/* Brand Logo & Title */}
          <div 
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-3.5 cursor-pointer group select-none"
          >
            <div className="w-11 h-11 rounded-lg bg-gradient-to-br from-brand-primary to-brand-secondary dark:from-[#133E7C] dark:to-[#1E40AF] flex items-center justify-center text-white shadow-md border border-brand-gold/40 group-hover:shadow-lg transition-all duration-200">
              <School className="w-6 h-6 text-brand-gold" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-brand-primary dark:text-white group-hover:text-brand-secondary dark:group-hover:text-blue-300 transition-colors">
                  Team Uniuyo
                </span>
                <span className="bg-blue-50 dark:bg-blue-950/70 text-brand-secondary dark:text-blue-300 border border-blue-200 dark:border-blue-800/70 text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded">
                  Hub
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Faculty of Law Competitions Portal</p>
            </div>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id || (item.id === 'competitions' && currentView === 'details');

              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-brand-primary dark:bg-blue-700 text-white shadow-sm'
                      : 'text-slate-700 dark:text-slate-200 hover:text-brand-primary dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-brand-gold' : 'text-slate-400 dark:text-slate-400'}`} />
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`text-xs px-1.5 py-0.2 rounded-full font-bold ml-0.5 ${
                        isActive
                          ? 'bg-brand-gold text-brand-primary'
                          : 'bg-slate-100 dark:bg-[#132342] text-brand-primary dark:text-blue-300 border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Action: Theme switcher and Mobile hamburger */}
          <div className="flex items-center gap-2">
            <ThemeToggle variant="header" />

            {/* Mobile menu button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1730] px-4 pt-3 pb-5 space-y-2 shadow-lg">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id || (item.id === 'competitions' && currentView === 'details');

            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-brand-primary dark:bg-blue-700 text-white'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-brand-gold' : 'text-slate-400 dark:text-slate-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                      isActive ? 'bg-brand-gold text-brand-primary' : 'bg-slate-100 dark:bg-[#132342] text-brand-primary dark:text-blue-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between px-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Appearance</span>
            <ThemeToggle variant="header" showLabelsOnMobile />
          </div>
        </div>
      )}
    </header>
  );
};
