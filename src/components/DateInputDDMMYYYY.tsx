import React, { useState, useEffect, useRef } from 'react';
import { Calendar, X, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  isoToDdmmyyyy,
  ddmmyyyyToIso,
  parseIsoLocalDate,
  dateToIsoYyyymmdd,
} from '../utils/dateFormat';

interface DateInputDDMMYYYYProps {
  value: string; // Stored as YYYY-MM-DD
  onChange: (isoDate: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const DateInputDDMMYYYY: React.FC<DateInputDDMMYYYYProps> = ({
  value,
  onChange,
  placeholder = 'DD/MM/YYYY',
  className = '',
  disabled = false,
  id,
  name,
}) => {
  const [text, setText] = useState<string>(() => isoToDdmmyyyy(value));
  const [error, setError] = useState<string | null>(null);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const initialDate = parseIsoLocalDate(value) || new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  const containerRef = useRef<HTMLDivElement>(null);

  // Sync external ISO value changes into visible DD/MM/YYYY text
  useEffect(() => {
    const formatted = isoToDdmmyyyy(value);
    setText(formatted);
    if (value) {
      setError(null);
      const parsed = parseIsoLocalDate(value);
      if (parsed) {
        setViewYear(parsed.getFullYear());
        setViewMonth(parsed.getMonth());
      }
    }
  }, [value]);

  // Close popover on outside click
  useEffect(() => {
    if (!isPickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isPickerOpen]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const prev = text;

    // Allow natural backspace/deletion without forcing slashes back in
    if (raw.length < prev.length) {
      const sanitized = raw.replace(/[^\d/]/g, '').slice(0, 10);
      setText(sanitized);
      if (!sanitized.trim()) {
        setError(null);
        onChange('');
        return;
      }
      if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(sanitized)) {
        const res = ddmmyyyyToIso(sanitized);
        if (res.valid) {
          setError(null);
          onChange(res.iso);
        } else {
          setError(res.error || 'Invalid date');
        }
      } else {
        setError(null);
      }
      return;
    }

    // Format input neatly as DD/MM/YYYY
    let next = raw.replace(/[^\d/]/g, '');
    if (!next.includes('/')) {
      const digits = next.slice(0, 8);
      if (digits.length > 4) {
        next = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
      } else if (digits.length > 2) {
        next = `${digits.slice(0, 2)}/${digits.slice(2)}`;
      } else {
        next = digits;
      }
    } else {
      // Auto-insert second slash when DD/MM is typed
      const parts = next.split('/').slice(0, 3);
      const d = (parts[0] || '').slice(0, 2);
      const m = (parts[1] || '').slice(0, 2);
      const y = (parts[2] || '').slice(0, 4);
      if (parts.length === 2 && m.length === 2 && raw.endsWith(m) && next.length === 5) {
        next = `${d}/${m}/`;
      } else if (parts.length === 1 && d.length === 2 && next.length === 2) {
        next = `${d}/`;
      } else if (parts.length === 2) {
        next = `${d}/${m}`;
      } else if (parts.length === 3) {
        next = `${d}/${m}/${y}`;
      }
    }

    next = next.slice(0, 10);
    setText(next);

    if (!next.trim()) {
      setError(null);
      onChange('');
      return;
    }

    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(next)) {
      const res = ddmmyyyyToIso(next);
      if (res.valid) {
        setError(null);
        onChange(res.iso);
      } else {
        setError(res.error || 'Invalid date');
      }
    } else {
      setError(null);
    }
  };

  const handleBlur = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      setError(null);
      if (value) onChange('');
      return;
    }
    const res = ddmmyyyyToIso(trimmed);
    if (!res.valid) {
      setError(res.error || 'Use DD/MM/YYYY format (e.g. 13/11/2026).');
    } else {
      setError(null);
      setText(isoToDdmmyyyy(res.iso));
      if (res.iso !== value) {
        onChange(res.iso);
      }
    }
  };

  const handleClear = () => {
    setText('');
    setError(null);
    onChange('');
  };

  const handleSelectDay = (day: number) => {
    const picked = new Date(viewYear, viewMonth, day);
    const iso = dateToIsoYyyymmdd(picked);
    setText(isoToDdmmyyyy(iso));
    setError(null);
    onChange(iso);
    setIsPickerOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Build calendar cells for picker
  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const selectedIso = value;

  return (
    <div ref={containerRef} className="relative space-y-1">
      <div className="relative flex items-center">
        <input
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          value={text}
          onChange={handleTextChange}
          onBlur={handleBlur}
          disabled={disabled}
          placeholder={placeholder}
          maxLength={10}
          className={`w-full pl-3 pr-14 py-2 rounded-lg border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-primary dark:focus:ring-blue-500 ${
            error
              ? 'border-rose-400 bg-rose-50/40 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-ink-inset text-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400'
          } ${className}`}
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {text && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              title="Clear date"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsPickerOpen((open) => !open)}
            title="Choose date from calendar"
            className="p-1 text-slate-500 dark:text-slate-400 hover:text-brand-primary dark:hover:text-blue-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer disabled:opacity-40"
          >
            <Calendar className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error ? (
        <p className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold">{error}</p>
      ) : (
        <p className="text-[10px] text-slate-400 dark:text-slate-500">
          Format: DD/MM/YYYY {value ? `• Stored ISO: ${value}` : ''}
        </p>
      )}

      {isPickerOpen && !disabled && (
        <div className="absolute left-0 top-full mt-1 z-50 w-64 bg-white dark:bg-ink-raised rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-brand-primary dark:text-white">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-bold text-slate-400 dark:text-slate-500">
            <span>Su</span>
            <span>Mo</span>
            <span>Tu</span>
            <span>We</span>
            <span>Th</span>
            <span>Fr</span>
            <span>Sa</span>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
            {Array.from({ length: firstDayOfMonth }).map((_, idx) => (
              <span key={`empty-${idx}`} className="h-7" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = dateToIsoYyyymmdd(new Date(viewYear, viewMonth, day));
              const isSelected = iso === selectedIso;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={`h-7 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-brand-primary dark:bg-blue-500 text-white dark:text-slate-950 font-bold'
                      : 'hover:bg-blue-50 dark:hover:bg-blue-900/40 hover:text-brand-primary dark:hover:text-blue-200 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
