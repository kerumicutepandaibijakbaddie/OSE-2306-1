import React, { useMemo, useState } from 'react';
import { Download, Edit2, Info, Plus, Trash2, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeLeadingSummary } from '../../lib/calculations';
import {
  EXTENSION_NOTES,
  LEADING_BASELINE_2026,
  LEADING_BASELINE_2027,
  LEADING_EXTENDED_2028,
} from '../../lib/constants';
import { LEADING_TEMPLATE_HEADERS, parseLeadingRows } from '../../lib/excelParsers';
import { exportToCsv } from '../../lib/exportCsv';
import type { LeadingIndicatorRecord } from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { ExcelUploadModal } from '../ExcelUploadModal';
import { SlideDrawer } from '../SlideDrawer';

interface LeadingIndicatorModuleProps {
  records: LeadingIndicatorRecord[];
  canEdit: boolean;
  canDelete: boolean;
  globalSearch: string;
  onSave: (rec: LeadingIndicatorRecord, id?: string) => Promise<void>;
  onBulkImport: (rows: LeadingIndicatorRecord[]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const EMPTY_IND: LeadingIndicatorRecord = {
  no: '',
  category: 'Leadership & Engagement',
  activity: '',
  frequencyTarget: 'Monthly',
  planned: 18,
  dueToDate: 6,
  periods: {},
  owner: 'HSE Manager',
};

export const LeadingIndicatorModule: React.FC<LeadingIndicatorModuleProps> = ({
  records,
  canEdit,
  canDelete,
  globalSearch,
  onSave,
  onBulkImport,
  onDelete,
}) => {
  const [show2026, setShow2026] = useState(true);
  const [show2027, setShow2027] = useState(true);
  const [showExtended, setShowExtended] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState<LeadingIndicatorRecord>(EMPTY_IND);
  const [deleteTarget, setDeleteTarget] = useState<LeadingIndicatorRecord | null>(null);

  const visiblePeriods = useMemo(() => {
    const list = [];
    if (show2026) list.push(...LEADING_BASELINE_2026);
    if (show2027) list.push(...LEADING_BASELINE_2027);
    if (showExtended) list.push(...LEADING_EXTENDED_2028);
    return list;
  }, [show2026, show2027, showExtended]);

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return records.filter(
      (r) =>
        !q || [r.no, r.category, r.activity, r.owner].join(' ').toLowerCase().includes(q),
    );
  }, [records, globalSearch]);

  const summary = useMemo(() => computeLeadingSummary(filtered), [filtered]);

  const categoryProgress = useMemo(() => {
    const map = new Map<string, { actual: number; due: number }>();
    filtered.forEach((r) => {
      const curr = map.get(r.category) || { actual: 0, due: 0 };
      const act = Object.values(r.periods || {}).reduce((s, v) => s + (Number(v) || 0), 0);
      curr.actual += act;
      curr.due += Number(r.dueToDate) || 0;
      map.set(r.category, curr);
    });
    return Array.from(map.entries()).map(([cat, v]) => ({
      category: cat,
      actual: v.actual,
      due: v.due,
      pct: v.due > 0 ? Math.min(100, Math.round((v.actual / v.due) * 100)) : 0,
    }));
  }, [filtered]);

  const periodTotals = useMemo(() => {
    return visiblePeriods.map((p) => {
      const total = filtered.reduce((sum, r) => sum + (Number(r.periods?.[p.key]) || 0), 0);
      return { key: p.key, label: p.label, total };
    });
  }, [visiblePeriods, filtered]);

  const togglePeriodCell = async (row: LeadingIndicatorRecord, periodKey: string) => {
    if (!canEdit || !row.id) return;
    const current = Number(row.periods?.[periodKey]) || 0;
    const nextVal = current === 0 ? 1 : 0;
    await onSave(
      {
        ...row,
        periods: { ...(row.periods || {}), [periodKey]: nextVal },
        updatedAt: new Date().toISOString(),
      },
      row.id,
    );
  };

  const handleExport = () => {
    exportToCsv(
      'SEPAT_HSSE_Leading_Indicator_Plan.csv',
      ['No.', 'Category', 'Activity / Programme', 'Frequency', 'Planned', 'Due to Date', ...visiblePeriods.map((p) => p.label)],
      filtered.map((r) => [
        r.no,
        r.category,
        r.activity,
        r.frequencyTarget,
        r.planned,
        r.dueToDate,
        ...visiblePeriods.map((p) => r.periods?.[p.key] ?? 0),
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            SEPAT HSSE Leading Indicator Plan
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Baseline Jul 2026 – Dec 2027 + 36 extended weeks through 30 Sep 2028
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setNotesOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Info className="h-3.5 w-3.5" />
            Extension Notes
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#0284C7] bg-sky-50 px-3.5 py-2 text-xs font-medium text-[#0284C7] hover:bg-sky-100"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Excel (.xlsx)
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingId(undefined);
                setForm({ ...EMPTY_IND, no: String(records.length + 1) });
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0369A1]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Record (Manual)
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Achievement vs. Due to Date</div>
          <div className="mt-1 font-data text-2xl font-semibold text-emerald-600">
            {summary.pctVsDue}%
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Achievement vs. Planned</div>
          <div className="mt-1 font-data text-2xl font-semibold text-[#0284C7]">
            {summary.pctVsPlanned}%
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Executed / Due</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-900">
            {summary.totalActual} / {summary.totalDue}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Planned Horizon</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-900">
            {summary.totalPlanned}
          </div>
        </div>
      </div>

      {/* Category Progress + Period Trend */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">Category Completion</h2>
          <div className="space-y-3.5">
            {categoryProgress.length === 0 ? (
              <p className="text-xs text-slate-500">No activities tracked yet.</p>
            ) : (
              categoryProgress.map((c) => (
                <div key={c.category}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-slate-700">{c.category}</span>
                    <span className="font-data text-slate-600">
                      {c.actual}/{c.due} ({c.pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        c.pct >= 85 ? 'bg-emerald-500' : c.pct >= 60 ? 'bg-amber-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${c.pct}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-7">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Period Execution Trend</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={periodTotals.slice(0, 18)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="total" name="Executed Count" fill="#0284C7" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Period Group Toggles & Interactive Matrix */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Show Horizon:</span>
            <button
              type="button"
              onClick={() => setShow2026((v) => !v)}
              className={`rounded-md border px-2.5 py-1 font-medium ${
                show2026
                  ? 'border-[#0B192C] bg-[#0B192C] text-white'
                  : 'border-slate-300 text-slate-600'
              }`}
            >
              Jul–Dec 2026
            </button>
            <button
              type="button"
              onClick={() => setShow2027((v) => !v)}
              className={`rounded-md border px-2.5 py-1 font-medium ${
                show2027
                  ? 'border-[#0B192C] bg-[#0B192C] text-white'
                  : 'border-slate-300 text-slate-600'
              }`}
            >
              Jan–Dec 2027
            </button>
            <button
              type="button"
              onClick={() => setShowExtended((v) => !v)}
              className={`rounded-md border px-2.5 py-1 font-medium ${
                showExtended
                  ? 'border-[#0284C7] bg-[#0284C7] text-white'
                  : 'border-slate-300 text-slate-600'
              }`}
            >
              +36 Ext. Weeks (to Sep 2028)
            </button>
          </div>
          {canEdit && (
            <span className="text-[11px] text-slate-500">Click any period cell to toggle 0 / 1</span>
          )}
        </div>

        <div className="hsse-scroll overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="sticky left-0 z-10 min-w-[260px] bg-slate-50 px-3 py-2.5 shadow-[1px_0_0_#e2e8f0]">
                  No. · Activity / Programme
                </th>
                <th className="px-2.5 py-2.5">Freq.</th>
                <th className="px-2.5 py-2.5 text-right">Plan</th>
                <th className="px-2.5 py-2.5 text-right">Due</th>
                <th className="px-2.5 py-2.5 text-right">Actual</th>
                {visiblePeriods.map((p) => (
                  <th key={p.key} className="whitespace-nowrap px-2 py-2.5 text-center font-data">
                    {p.label}
                  </th>
                ))}
                {canEdit && <th className="px-2.5 py-2.5 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={visiblePeriods.length + (canEdit ? 6 : 5)}
                    className="px-6 py-12 text-center text-slate-500"
                  >
                    No leading indicator activities configured yet.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const rowActual = Object.values(r.periods || {}).reduce(
                    (s, v) => s + (Number(v) || 0),
                    0,
                  );
                  return (
                    <tr key={r.id || r.no} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 bg-white px-3 py-2 shadow-[1px_0_0_#e2e8f0]">
                        <div className="font-medium text-slate-900">
                          <span className="font-data text-slate-500">{r.no}.</span> {r.activity}
                        </div>
                        <div className="text-[11px] text-slate-500">{r.category}</div>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-slate-600">
                        {r.frequencyTarget}
                      </td>
                      <td className="px-2.5 py-2 text-right font-data">{r.planned}</td>
                      <td className="px-2.5 py-2 text-right font-data">{r.dueToDate}</td>
                      <td className="px-2.5 py-2 text-right font-data font-semibold text-[#0284C7]">
                        {rowActual}
                      </td>
                      {visiblePeriods.map((p) => {
                        const val = Number(r.periods?.[p.key]) || 0;
                        return (
                          <td key={p.key} className="px-1 py-1.5 text-center">
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() => togglePeriodCell(r, p.key)}
                              className={`h-7 min-w-[32px] rounded font-data text-[11px] font-medium transition-colors ${
                                val > 0
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-slate-100/70 text-slate-400 hover:bg-slate-200'
                              } ${!canEdit ? 'cursor-default' : ''}`}
                            >
                              {val > 0 ? val : '·'}
                            </button>
                          </td>
                        );
                      })}
                      {canEdit && (
                        <td className="whitespace-nowrap px-2.5 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(r.id);
                              setForm({ ...r });
                              setDrawerOpen(true);
                            }}
                            className="mr-1 rounded p-1 text-slate-500 hover:bg-slate-200/70"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          {canDelete && r.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Delete (Admin only)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
              {filtered.length > 0 && (
                <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold">
                  <td className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 text-slate-900 shadow-[1px_0_0_#e2e8f0]">
                    Overall Achievement (Summary Row)
                  </td>
                  <td className="px-2.5 py-2.5 text-slate-500">—</td>
                  <td className="px-2.5 py-2.5 text-right font-data">{summary.totalPlanned}</td>
                  <td className="px-2.5 py-2.5 text-right font-data">{summary.totalDue}</td>
                  <td className="px-2.5 py-2.5 text-right font-data text-emerald-700">
                    {summary.totalActual} ({summary.pctVsDue}%)
                  </td>
                  {periodTotals.map((pt) => (
                    <td key={pt.key} className="px-1 py-2.5 text-center font-data text-slate-800">
                      {pt.total}
                    </td>
                  ))}
                  {canEdit && <td />}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activity Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Edit Leading Indicator' : 'Add Leading Indicator Activity'}
        subtitle="SEPAT HSSE Plan Indicator.xlsx"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSave(
              {
                ...form,
                planned: Number(form.planned) || 0,
                dueToDate: Number(form.dueToDate) || 0,
                updatedAt: new Date().toISOString(),
              },
              editingId,
            );
            setDrawerOpen(false);
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">No.</label>
              <input
                required
                value={form.no}
                onChange={(e) => setForm({ ...form, no: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Category</label>
              <input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Activity / Programme</label>
            <input
              required
              value={form.activity}
              onChange={(e) => setForm({ ...form, activity: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Frequency</label>
              <input
                value={form.frequencyTarget}
                onChange={(e) => setForm({ ...form, frequencyTarget: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Planned</label>
              <input
                type="number"
                min={0}
                value={form.planned}
                onChange={(e) => setForm({ ...form, planned: Number(e.target.value) || 0 })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Due to Date</label>
              <input
                type="number"
                min={0}
                value={form.dueToDate}
                onChange={(e) => setForm({ ...form, dueToDate: Number(e.target.value) || 0 })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Responsible Owner</label>
            <input
              value={form.owner}
              onChange={(e) => setForm({ ...form, owner: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0284C7] px-4 py-2 font-medium text-white hover:bg-[#0369A1]"
            >
              Save Activity
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* Extension Notes Drawer */}
      <SlideDrawer
        open={notesOpen}
        onClose={() => setNotesOpen(false)}
        title="Extension Notes"
        subtitle="SEPAT HSSE Plan Indicator · Schedule Basis & Extensions"
      >
        <div className="space-y-4">
          {EXTENSION_NOTES.map((note, idx) => (
            <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-900">{note.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{note.body}</p>
            </div>
          ))}
        </div>
      </SlideDrawer>

      <ExcelUploadModal<LeadingIndicatorRecord>
        open={uploadOpen}
        title="Bulk Upload Leading Indicator Plan (.xlsx)"
        subtitle="Import SEPAT HSSE leading activities and targets from Excel"
        templateFilename="SEPAT_Leading_Indicator_Template.xlsx"
        templateSheetName="Leading Plan"
        templateHeaders={LEADING_TEMPLATE_HEADERS}
        templateSampleRow={[
          '1',
          'Leadership & Engagement',
          'Management HSSE Site Walkabout',
          'Monthly',
          18,
          6,
          'HSE Manager',
        ]}
        preferredSheetHints={['leading', 'plan', 'indicator', 'sepat']}
        previewColumns={[
          { key: 'no', label: 'No.' },
          { key: 'category', label: 'Category' },
          { key: 'activity', label: 'Activity / Programme' },
          { key: 'frequencyTarget', label: 'Frequency' },
          { key: 'planned', label: 'Planned' },
          { key: 'dueToDate', label: 'Due' },
        ]}
        parseSheet={(rows) => parseLeadingRows(rows)}
        onImport={onBulkImport}
        onClose={() => setUploadOpen(false)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Move Activity to Trash"
        description={`Move "${deleteTarget?.activity}" to Admin Trash?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget?.id) await onDelete(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
