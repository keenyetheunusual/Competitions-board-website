import React from 'react';
import { ViewMode } from '../types/competition';
import { Trophy, School, MapPin } from 'lucide-react';

interface FooterProps {
  onNavigate: (view: ViewMode) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="bg-brand-primary dark:bg-[#09152B] text-slate-200 border-t border-brand-deep dark:border-slate-800 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Column 1: Institutional info */}
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center border border-white/20">
                <School className="w-5 h-5 text-brand-gold" />
              </div>
              <div>
                <h3 className="text-white font-bold text-base tracking-tight">
                  Team Uniuyo Competitions Hub
                </h3>
                <p className="text-xs text-slate-300">
                  Faculty of Law • University of Uyo
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-400 max-w-md leading-relaxed">
              The official competitions portal for Faculty of Law students at the University of Uyo. Discover opportunities, express interest, and track moot court, arbitration, legal research, and other academic and advocacy competitions.
            </p>

            <div className="flex items-center gap-2 text-xs text-slate-400 pt-1">
              <MapPin className="w-3.5 h-3.5 text-brand-gold shrink-0" />
              <span>Main Campus, Faculty of Law, University of Uyo, Akwa Ibom State, Nigeria</span>
            </div>
          </div>

          {/* Column 2: Navigation Links */}
          <div className="space-y-3">
            <h4 className="text-white font-semibold text-xs tracking-wider uppercase border-b border-white/10 pb-2">
              Navigation
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  onClick={() => onNavigate('dashboard')}
                  className="hover:text-brand-gold transition-colors text-slate-300 hover:underline cursor-pointer"
                >
                  Dashboard Overview
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('competitions')}
                  className="hover:text-brand-gold transition-colors text-slate-300 hover:underline cursor-pointer"
                >
                  All Competitions List
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('calendar')}
                  className="hover:text-brand-gold transition-colors text-slate-300 hover:underline cursor-pointer"
                >
                  Calendar & Deadlines
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col md:flex-row items-center justify-between text-xs text-slate-400 gap-4">
          <p className="text-center md:text-left">
            © 2026 Competitions Board, LAWSAN Uniuyo. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-3 gap-y-2 text-xs text-center md:text-right">
            <span className="inline-flex items-center justify-center gap-1.5 text-slate-400">
              <Trophy className="w-3 h-3 text-brand-gold shrink-0" />
              <span>Building Practical Legal Skills, One Competition at a Time.</span>
            </span>
            <span className="hidden md:inline">•</span>
            <button
              onClick={() => onNavigate('admin-login')}
              className="hover:text-brand-gold transition-colors text-slate-400 hover:underline cursor-pointer shrink-0"
            >
              Board Administration
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
