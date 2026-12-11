import React from 'react';
import { ViewMode } from '../types/competition';
import { Scale } from 'lucide-react';

interface FooterProps {
  onNavigate: (view: ViewMode) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const link =
    'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer';

  return (
    <footer className="mt-24 border-t border-slate-200 dark:border-white/[0.07] bg-white dark:bg-ink-sunken">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-10">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-10">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-md bg-blue-500 flex items-center justify-center text-slate-950">
                <Scale className="w-4 h-4" strokeWidth={2.25} />
              </span>
              <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Team Uniuyo Competitions Hub
              </span>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-[46ch] leading-relaxed">
              Run by the Competitions Board, LAWSAN Uniuyo. Faculty of Law, Main Campus, University of Uyo, Akwa Ibom State.
            </p>
          </div>

          <nav aria-label="Footer" className="space-y-3">
            <h3 className="text-[13px] font-semibold text-slate-900 dark:text-slate-200">Explore</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('dashboard')} className={link}>
                  Overview
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('competitions')} className={link}>
                  Competitions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('calendar')} className={link}>
                  Calendar
                </button>
              </li>
            </ul>
          </nav>

          <div className="space-y-3">
            <h3 className="text-[13px] font-semibold text-slate-900 dark:text-slate-200">Board</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('admin-login')} className={link}>
                  Board administration
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-200 dark:border-white/[0.07] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-400 dark:text-slate-500">
          <p>© 2026 Competitions Board, LAWSAN Uniuyo</p>
          <p>Building practical legal skills, one competition at a time.</p>
        </div>
      </div>
    </footer>
  );
};
