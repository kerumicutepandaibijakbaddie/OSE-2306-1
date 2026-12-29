import React, { useMemo, useState } from 'react';
import { Download, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { exportToCsv } from '../../lib/exportCsv';
import type { ActivityActionType, ActivityLogRecord } from '../../lib/types';

interface ActivityLogsPanelProps {
  logs: ActivityLogRecord[];
  onRefresh?: () => Promise<void>;
}

const ACTION_TYPES: ActivityActionType[] = [
  'LOGIN',
  'LOGOUT',
  'CREATE',
  'EDIT',
  'BULK_UPLOAD',
  'DELETE',
  'RESTORE',
  'PERMANENT_DELETE',
  'USER_APPROVED',
  'ROLE_CHANGED',
  'SETTINGS_UPDATED',
];

const ACTION_COLOR: Record<ActivityActionType, string> = {
  LOGIN: 'bg-sky-50 text-sky-700 border-sky-200',
  LOGOUT: 'bg-slate-100 text-slate-600 border-slate-200',
  CREATE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  EDIT: 'bg-amber-50 text-amber-800 border-amber-200',
  BULK_UPLOAD: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  DELETE: 'bg-red-50 text-red-700 border-red-200',
  RESTORE: 'bg-teal-50 text-teal-700 border-teal-200',
  PERMANENT_DELETE: 'bg-red-100 text-red-800 border-red-300',
  USER_APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ROLE_CHANGED: 'bg-amber-50 text-amber-800 border-amber-200',
  SETTINGS_UPDATED: 'bg-slate-100 text-slate-700 border-slate-300',
};

function formatTs(ts: string): string {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString('en-MY', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const ActivityLogsPanel: React.FC<ActivityLogsPanelProps> = ({ logs, onRefresh }) => {
  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState<'ALL' | ActivityActionType>('ALL');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const uniqueUsers = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((l) => l.userEmail && set.add(l.userEmail));
    return Array.from(set).sort();
  }, [logs]);

  const uniqueModules = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((l) => l.module && set.add(l.module));
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...logs]
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      .filter((l) => {
        if (userFilter !== 'ALL' && l.userEmail !== userFilter) return false;
        if (actionFilter !== 'ALL' && l.actionType !== actionFilter) return false;
        if (moduleFilter !== 'ALL' && l.module !== moduleFilter) return false;
        const day = (l.timestamp || '').slice(0, 10);
        if (startDate && day < startDate) return false;
        if (endDate && day > endDate) return false;
        if (!q) return true;
        return [l.userName, l.userEmail, l.actionType, l.module, l.recordId, l.details]
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
  }, [logs, search, userFilter, actionFilter, moduleFilter, startDate, endDate]);

  const handleExport = () => {
    exportToCsv(
      'OSE_SEPAT_Activity_Logs.csv',
      ['Timestamp', 'User Name', 'Email', 'Role', 'Action', 'Module', 'Record ID', 'Details'],
      filtered.map((l) => [
        l.timestamp,
        l.userName,
        l.userEmail,
        l.role,
        l.actionType,
        l.module,
        l.recordId,
        l.details,
      ]),
    );
  };

  const handleRefresh = async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#0284C7]">
            <ShieldCheck className="h-4 w-4" />
            Admin-Only Audit Trail
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Activity & Login Logs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Immutable record of logins, edits, bulk Excel imports, deletions, restores, and access
            changes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0B192C] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#132742]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, action, record ref, details..."
              className="w-full rounded-md border border-slate-300 py-2 pl-8 pr-3 text-xs focus:border-[#0284C7] focus:outline-none"
            />
          </div>
          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="ALL">All Users</option>
            {uniqueUsers.map((email) => (
              <option key={email} value={email}>
                {email}
              </option>
            ))}
          </select>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as 'ALL' | ActivityActionType)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="ALL">All Actions</option>
            {ACTION_TYPES.map((a) => (
              <option key={a} value={a}>
                {a.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="ALL">All Modules</option>
            {uniqueModules.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              title="From date"
              className="w-full min-w-0 rounded-md border border-slate-300 px-2 py-2 font-data text-[11px]"
            />
            <span className="text-slate-400">–</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              title="To date"
              className="w-full min-w-0 rounded-md border border-slate-300 px-2 py-2 font-data text-[11px]"
            />
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-data">
            Showing {filtered.length} of {logs.length} events
          </span>
          {(search ||
            userFilter !== 'ALL' ||
            actionFilter !== 'ALL' ||
            moduleFilter !== 'ALL' ||
            startDate ||
            endDate) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setUserFilter('ALL');
                setActionFilter('ALL');
                setModuleFilter('ALL');
                setStartDate('');
                setEndDate('');
              }}
              className="font-medium text-[#0284C7] hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="hsse-scroll overflow-x-auto">
          <table className="w-full min-w-[1000px] border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Record Ref</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-slate-500">
                    No activity logs match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((l, idx) => (
                  <tr key={l.id || `${l.timestamp}-${idx}`} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-2.5 font-data text-[11px] text-slate-600">
                      {formatTs(l.timestamp)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-slate-900">{l.userName || '—'}</div>
                      <div className="text-[11px] text-slate-500">{l.userEmail}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 capitalize text-slate-600">
                      {l.role}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5">
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 font-data text-[10px] font-semibold ${
                          ACTION_COLOR[l.actionType] || 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {l.actionType.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">{l.module}</td>
                    <td className="max-w-[140px] truncate px-4 py-2.5 font-data text-slate-600">
                      {l.recordId || '—'}
                    </td>
                    <td className="max-w-[280px] px-4 py-2.5 text-slate-600">{l.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
