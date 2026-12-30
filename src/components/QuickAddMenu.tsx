import React from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  GitBranch,
  GraduationCap,
  Leaf,
  Recycle,
  Scale,
  X,
} from 'lucide-react';
import type { NavModuleId } from '../lib/types';

interface QuickAddMenuProps {
  open: boolean;
  onClose: () => void;
  onJump: (module: NavModuleId) => void;
}

const ACTIONS: Array<{
  module: NavModuleId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    module: 'incidents',
    title: 'Report HSE Incident',
    subtitle: 'Add to Consolidation Report or upload Excel',
    icon: AlertTriangle,
  },
  {
    module: 'performance',
    title: 'Log Performance KPI',
    subtitle: 'Update Company & Contractor totals',
    icon: BarChart3,
  },
  {
    module: 'legal',
    title: 'Update Legal Compliance (EOC)',
    subtitle: 'HSE-REG-0001 regulatory register',
    icon: Scale,
  },
  {
    module: 'moc',
    title: 'Raise Management of Change',
    subtitle: 'Track approvals, risk level, and ageing',
    icon: GitBranch,
  },
  {
    module: 'scheduled_waste',
    title: 'Log Scheduled Waste',
    subtitle: 'DOE e-SWIS consignment & 3R movement',
    icon: Recycle,
  },
  {
    module: 'leading',
    title: 'Log Leading Indicator',
    subtitle: 'Toggle monthly or extended weekly completion',
    icon: Activity,
  },
  {
    module: 'training',
    title: 'Update Training Matrix',
    subtitle: 'Add personnel role or edit M/C/R/S codes',
    icon: GraduationCap,
  },
  {
    module: 'ghg',
    title: 'Log GHG Emissions',
    subtitle: 'Daily fuel, flaring, venting & Scope 2 activity',
    icon: Leaf,
  },
];

export const QuickAddMenu: React.FC<QuickAddMenuProps> = ({ open, onClose, onJump }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Quick Add / Update</h2>
            <p className="text-xs text-slate-500">Jump directly to any HSSE workbook module</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close Quick Add menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
          {ACTIONS.map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.module}
                type="button"
                onClick={() => {
                  onJump(a.module);
                  onClose();
                }}
                className="flex items-start gap-3 rounded-md border border-slate-200 p-3 text-left transition-colors hover:border-sky-300 hover:bg-sky-50/40"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[#0B192C]">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">{a.title}</div>
                  <div className="mt-0.5 text-[11px] leading-snug text-slate-500">{a.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
