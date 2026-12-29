import React, { useMemo, useState } from 'react';
import { AlertTriangle, RotateCcw, Search, Trash2, X } from 'lucide-react';
import type { TrashRecord } from '../../lib/types';

interface TrashPanelProps {
  items: TrashRecord[];
  onRestore: (item: TrashRecord) => Promise<void>;
  onPermanentDelete: (item: TrashRecord) => Promise<void>;
}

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
  });
}

export const TrashPanel: React.FC<TrashPanelProps> = ({
  items,
  onRestore,
  onPermanentDelete,
}) => {
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Two-step double confirmation state for permanent delete
  const [purgeTarget, setPurgeTarget] = useState<TrashRecord | null>(null);
  const [confirmStep, setConfirmStep] = useState<1 | 2>(1);
  const [confirmText, setConfirmText] = useState('');

  const modules = useMemo(() => {
    const s = new Set<string>();
    items.forEach((i) => i.moduleLabel && s.add(i.moduleLabel));
    return Array.from(s).sort();
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...items]
      .sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''))
      .filter((i) => {
        if (moduleFilter !== 'ALL' && i.moduleLabel !== moduleFilter) return false;
        if (!q) return true;
        return [i.moduleLabel, i.recordRef, i.deletedBy, i.deletedByName, i.originalId]
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
  }, [items, search, moduleFilter]);

  const closePurgeModal = () => {
    setPurgeTarget(null);
    setConfirmStep(1);
    setConfirmText('');
  };

  const handleRestore = async (item: TrashRecord) => {
    setBusyId(item.id || item.originalId);
    try {
      await onRestore(item);
    } finally {
      setBusyId(null);
    }
  };

  const handleFinalPurge = async () => {
    if (!purgeTarget || confirmText.trim().toUpperCase() !== 'DELETE') return;
    setBusyId(purgeTarget.id || purgeTarget.originalId);
    try {
      await onPermanentDelete(purgeTarget);
      closePurgeModal();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-xs font-medium text-red-600">
          <Trash2 className="h-4 w-4" />
          Admin-Only Soft-Delete Recovery
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">Trash</h1>
        <p className="mt-1 text-sm text-slate-500">
          Deleted records from any module are retained here so Administrators can undo deletions or
          permanently purge entries with double confirmation.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search module, record reference, deleted by..."
              className="w-full rounded-md border border-slate-300 py-2 pl-8 pr-3 text-xs focus:border-[#0284C7] focus:outline-none"
            />
          </div>
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            <option value="ALL">All Modules</option>
            {modules.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="font-data text-xs text-slate-500">
          {filtered.length} item{filtered.length !== 1 ? 's' : ''} in Trash
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="hsse-scroll overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Record Reference / Title</th>
                <th className="px-4 py-3">Deleted By</th>
                <th className="px-4 py-3">Deleted At</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-14 text-center text-slate-500">
                    Trash is empty. Deleted records will appear here for recovery.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const rowKey = item.id || item.originalId;
                  const isBusy = busyId === rowKey;
                  return (
                    <tr key={rowKey} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">
                        {item.moduleLabel}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{item.recordRef}</div>
                        <div className="font-data text-[11px] text-slate-400">
                          ID: {item.originalId}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-900">{item.deletedByName || 'Admin'}</div>
                        <div className="text-[11px] text-slate-500">{item.deletedBy}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-data text-slate-600">
                        {formatTs(item.deletedAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRestore(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Undo / Restore
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setPurgeTarget(item);
                              setConfirmStep(1);
                              setConfirmText('');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete Permanently
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Double Confirmation Modal for Permanent Delete */}
      {purgeTarget && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-red-100 text-red-700">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {confirmStep === 1
                      ? 'Confirm Permanent Deletion (Step 1 of 2)'
                      : 'Final Confirmation (Step 2 of 2)'}
                  </h2>
                  <p className="text-[11px] text-slate-500">{purgeTarget.moduleLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closePurgeModal}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs text-slate-600">
              {confirmStep === 1 ? (
                <>
                  <p className="leading-relaxed">
                    You are about to permanently remove{' '}
                    <span className="font-semibold text-slate-900">{purgeTarget.recordRef}</span>{' '}
                    from Trash. Once purged, this record cannot be restored.
                  </p>
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
                    This action will be recorded permanently in the Activity & Login Logs.
                  </div>
                </>
              ) : (
                <>
                  <p className="leading-relaxed">
                    To confirm permanent deletion of{' '}
                    <span className="font-semibold text-slate-900">{purgeTarget.recordRef}</span>,
                    type <span className="font-mono font-semibold text-red-700">DELETE</span> below.
                  </p>
                  <input
                    type="text"
                    autoFocus
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    placeholder="Type DELETE to confirm"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs focus:border-red-500 focus:outline-none"
                  />
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={closePurgeModal}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
              {confirmStep === 1 ? (
                <button
                  type="button"
                  onClick={() => setConfirmStep(2)}
                  className="rounded-md bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700"
                >
                  Continue to Final Step
                </button>
              ) : (
                <button
                  type="button"
                  disabled={
                    confirmText.trim().toUpperCase() !== 'DELETE' ||
                    busyId === (purgeTarget.id || purgeTarget.originalId)
                  }
                  onClick={() => void handleFinalPurge()}
                  className="rounded-md bg-red-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Permanently Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
