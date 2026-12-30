import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  GraduationCap,
  History,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Plus,
  Recycle,
  Scale,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { PROJECT_TITLE } from '../lib/constants';
import type { NavModuleId, UserProfile } from '../lib/types';
import { CompanyLogo } from './CompanyLogo';

interface AppShellProps {
  activeModule: NavModuleId;
  onSelectModule: (m: NavModuleId) => void;
  user: UserProfile;
  pendingCount: number;
  trashCount?: number;
  previewMode?: boolean;
  onExitPreviewToLogin?: () => void;
  globalSearch: string;
  onGlobalSearchChange: (v: string) => void;
  onQuickAdd: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavModuleId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: 'overview', label: 'Executive Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'incidents', label: 'HSE Incidents', shortLabel: 'Incidents', icon: AlertTriangle },
  { id: 'performance', label: 'HSE Performance', shortLabel: 'Performance', icon: BarChart3 },
  { id: 'legal', label: 'Legal Register', shortLabel: 'Legal', icon: Scale },
  { id: 'moc', label: 'MOC Tracker', shortLabel: 'MOC', icon: GitBranch },
  { id: 'scheduled_waste', label: 'Scheduled Waste', shortLabel: 'Sched. Waste', icon: Recycle },
  { id: 'leading', label: 'Leading Indicators', shortLabel: 'Leading', icon: Activity },
  { id: 'training', label: 'Training Matrix', shortLabel: 'Training', icon: GraduationCap },
  { id: 'ghg', label: 'GHG Emissions', shortLabel: 'GHG', icon: Leaf },
  { id: 'admin', label: 'Admin & Settings', shortLabel: 'Admin', icon: Settings, adminOnly: true },
  { id: 'logs', label: 'Activity & Login Logs', shortLabel: 'Logs', icon: History, adminOnly: true },
  { id: 'trash', label: 'Trash', shortLabel: 'Trash', icon: Trash2, adminOnly: true },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeModule,
  onSelectModule,
  user,
  pendingCount,
  trashCount = 0,
  previewMode = false,
  onExitPreviewToLogin,
  globalSearch,
  onGlobalSearchChange,
  onQuickAdd,
  onSignOut,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdmin = !previewMode && user.role === 'admin';
  const canEdit = !previewMode && (user.role === 'admin' || user.role === 'staff');

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const currentTitle =
    NAV_ITEMS.find((i) => i.id === activeModule)?.label || 'Executive Overview';

  const roleLabel =
    user.role === 'admin' ? 'Admin' : user.role === 'staff' ? 'Staff' : 'Viewer';

  return (
    <div className="flex min-h-screen bg-[#F4F6F9]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col bg-[#0B192C] text-slate-200 transition-all duration-150 lg:flex ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <CompanyLogo variant="dark" compact={collapsed} showSubline={!collapsed} />
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectModule(item.id)}
                title={collapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#0284C7] text-white'
                    : 'text-slate-300 hover:bg-[#132742] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                {!collapsed && item.id === 'admin' && pendingCount > 0 && (
                  <span className="rounded bg-amber-500 px-1.5 py-0.5 font-data text-[11px] font-semibold text-slate-950">
                    {pendingCount}
                  </span>
                )}
                {!collapsed && item.id === 'trash' && trashCount > 0 && (
                  <span className="rounded bg-slate-700 px-1.5 py-0.5 font-data text-[11px] font-medium text-slate-200">
                    {trashCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          {!collapsed && (
            <div className="mb-2 px-2">
              <div className="truncate text-xs font-medium text-white">{user.displayName}</div>
              <div className="truncate text-[11px] text-slate-400">
                {roleLabel} · {user.email}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>{previewMode ? 'Exit Preview' : 'Sign Out'}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-64 flex-col bg-[#0B192C] text-white">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <CompanyLogo variant="dark" showSubline />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1.5 text-slate-300 hover:bg-white/10"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectModule(item.id);
                      setMobileOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-medium ${
                      active ? 'bg-[#0284C7] text-white' : 'text-slate-300 hover:bg-[#132742]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.id === 'admin' && pendingCount > 0 && (
                      <span className="rounded bg-amber-500 px-1.5 py-0.5 font-data text-[11px] font-semibold text-slate-950">
                        {pendingCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-3">
              <button
                type="button"
                onClick={onSignOut}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900">{currentTitle}</div>
              <div className="hidden truncate text-[11px] text-slate-500 sm:block" title={PROJECT_TITLE}>
                {PROJECT_TITLE}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search registers..."
                className="w-56 rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 transition-colors focus:border-[#0284C7] focus:bg-white focus:outline-none lg:w-64"
              />
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => onSelectModule('admin')}
                className="relative rounded-md border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
                title="Pending Admin Approvals"
                aria-label="Pending Admin Approvals"
              >
                <Bell className="h-4 w-4" />
                {pendingCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 font-data text-[10px] font-semibold text-slate-950">
                    {pendingCount}
                  </span>
                )}
              </button>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={onQuickAdd}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[#0284C7] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0369A1]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Quick Add</span>
              </button>
            )}

            <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 text-right xl:flex">
              <div>
                <div className="text-xs font-medium text-slate-900">{user.displayName}</div>
                <div className="text-[11px] text-slate-500">{roleLabel}</div>
              </div>
            </div>
          </div>
        </header>

        {previewMode && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 lg:px-6">
            <span>
              <strong>Read-Only Preview Mode:</strong> Viewing sample data only. Log in or register
              with an <span className="font-medium">@oceanstarelite.com</span> account to edit,
              upload Excel files, or save records.
            </span>
            {onExitPreviewToLogin && (
              <button
                type="button"
                onClick={onExitPreviewToLogin}
                className="shrink-0 rounded-md bg-[#0B192C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#132742]"
              >
                Sign In / Register
              </button>
            )}
          </div>
        )}

        <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
};
