import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';

interface StatusBadgeProps {
  registered: boolean;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  registered,
  size = 'md',
  showIcon = true,
}) => {
  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
    lg: 'text-sm px-3.5 py-1.5 font-medium',
  }[size];

  const iconSizes = {
    sm: 'w-3 h-3',
    md: 'w-3.5 h-3.5',
    lg: 'w-4 h-4',
  }[size];

  if (registered) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded font-medium bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-400 ${sizeClasses}`}
      >
        {showIcon && <CheckCircle2 className={`${iconSizes} shrink-0`} />}
        <span>Registered</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded font-medium bg-slate-100 dark:bg-ink-inset text-slate-500 dark:text-slate-400 ${sizeClasses}`}
    >
      {showIcon && <XCircle className={`${iconSizes} shrink-0 opacity-70`} />}
      <span>Not registered</span>
    </span>
  );
};
