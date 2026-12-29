import React from 'react';
import { APP_NAME } from '../lib/constants';

export const COMPANY_LOGO_URL = '/assets/aistudio/image_22044e3c.png';

interface CompanyLogoProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
  showSubline?: boolean;
}

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  variant = 'dark',
  compact = false,
  showSubline = false,
}) => {
  const isDark = variant === 'dark';

  return (
    <div className="flex items-center gap-3 min-w-0">
      <div
        className={`flex shrink-0 items-center justify-center rounded-md bg-white ${
          compact ? 'h-9 w-9 p-1' : 'h-9 px-2 py-1'
        } ${isDark ? 'shadow-sm' : 'border border-slate-200'}`}
      >
        <img
          src={COMPANY_LOGO_URL}
          alt="OceanSTAR Logo"
          referrerPolicy="no-referrer"
          className={
            compact ? 'h-full w-full object-contain' : 'h-7 w-auto max-w-[84px] object-contain'
          }
        />
      </div>
      {!compact && (
        <div className="min-w-0">
          <div
            className={`truncate text-sm font-semibold tracking-tight ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            {APP_NAME}
          </div>
          {showSubline && (
            <div
              className={`truncate text-[11px] ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              OSE SEPAT · HSSE Portal
            </div>
          )}
        </div>
      )}
    </div>
  );
};
