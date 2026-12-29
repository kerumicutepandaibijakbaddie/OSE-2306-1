import React, { useMemo, useState } from 'react';
import { Download, Edit2, Plus, Trash2, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeTrainingSummary } from '../../lib/calculations';
import { TRAINING_CODE_META, TRAINING_PACKAGES } from '../../lib/constants';
import { parseTrainingRows, TRAINING_TEMPLATE_HEADERS } from '../../lib/excelParsers';
import { exportToCsv } from '../../lib/exportCsv';
import type { TrainingCode, TrainingRoleRecord } from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { ExcelUploadModal } from '../ExcelUploadModal';
import { SlideDrawer } from '../SlideDrawer';

interface TrainingModuleProps {
  records: TrainingRoleRecord[];
  canEdit: boolean;
  canDelete: boolean;
  globalSearch: string;
  onSave: (rec: TrainingRoleRecord, id?: string) => Promise<void>;
  onBulkImport: (rows: TrainingRoleRecord[]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const CODE_CYCLE: TrainingCode[] = ['', 'M', 'C', 'R', 'S'];

const EMPTY_ROLE: TrainingRoleRecord = {
  roleTitle: '',
  department: 'Operations',
  companyType: 'COMPANY',
  headcount: 1,
  completedCount: 1,
  nearestExpiry: '',
  requirements: {},
};

export const TrainingModule: React.FC<TrainingModuleProps> = ({
  records,
  canEdit,
  canDelete,
  globalSearch,
  onSave,
  onBulkImport,
  onDelete,
}) => {
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [codeFilter, setCodeFilter] = useState<'ALL' | Exclude<TrainingCode, ''>>('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState<TrainingRoleRecord>(EMPTY_ROLE);
  const [deleteTarget, setDeleteTarget] = useState<TrainingRoleRecord | null>(null);

  const departments = useMemo(() => {
    const s = new Set<string>();
    records.forEach((r) => r.department && s.add(r.department));
    return Array.from(s).sort();
  }, [records]);

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return records.filter((r) => {
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false;
      if (codeFilter !== 'ALL') {
        const hasCode = Object.values(r.requirements || {}).includes(codeFilter);
        if (!hasCode) return false;
      }
      if (!q) return true;
      return [r.roleTitle, r.department, r.companyType].join(' ').toLowerCase().includes(q);
    });
  }, [records, deptFilter, codeFilter, globalSearch]);

  const summary = useMemo(() => computeTrainingSummary(filtered), [filtered]);

  const codeChart = [
    { name: 'Mandatory (M)', count: summary.codeM, color: '#EF4444' },
    { name: 'Compulsory (C)', count: summary.codeC, color: '#F59E0B' },
    { name: 'Recommended (R)', count: summary.codeR, color: '#0284C7' },
    { name: 'Selected (S)', count: summary.codeS, color: '#10B981' },
  ];

  const cycleCode = async (row: TrainingRoleRecord, pkgKey: string) => {
    if (!canEdit || !row.id) return;
    const current = (row.requirements?.[pkgKey] || '') as TrainingCode;
    const nextIdx = (CODE_CYCLE.indexOf(current) + 1) % CODE_CYCLE.length;
    const nextCode = CODE_CYCLE[nextIdx];
    await onSave(
      {
        ...row,
        requirements: { ...(row.requirements || {}), [pkgKey]: nextCode },
        updatedAt: new Date().toISOString(),
      },
      row.id,
    );
  };

  const handleExport = () => {
    exportToCsv(
      'HSE_Training_Matrix.csv',
      [
        'Role / Position',
        'Department',
        'Company',
        'Headcount',
        'Completed',
        'Nearest Expiry',
        ...TRAINING_PACKAGES.map((p) => p.label),
      ],
      filtered.map((r) => [
        r.roleTitle,
        r.department,
        r.companyType,
        r.headcount,
        r.completedCount,
        r.nearestExpiry,
        ...TRAINING_PACKAGES.map((p) => r.requirements?.[p.key] || ''),
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            HSE Training Matrix
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Training Matrix.xlsx · Competency & regulatory legend codes (M / C / R / S)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
                setForm(EMPTY_ROLE);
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

      {/* KPIs + Legend */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Overall Compliance</div>
          <div className="mt-1 font-data text-2xl font-semibold text-emerald-600">
            {summary.compliancePct}%
          </div>
          <div className="mt-0.5 font-data text-[11px] text-slate-500">
            {summary.totalCompleted} / {summary.totalHeadcount} personnel
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Roles Mapped</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-900">
            {summary.rolesCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Mandatory Slots (M)</div>
          <div className="mt-1 font-data text-2xl font-semibold text-red-600">{summary.codeM}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Expiring Within 60d</div>
          <div className="mt-1 font-data text-2xl font-semibold text-amber-600">
            {summary.expiringAlerts}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-7">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            Requirements Breakdown by Code (M / C / R / S)
          </h2>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={codeChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={56}>
                  {codeChart.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Training Code Legend</h2>
          <ul className="space-y-3 text-xs">
            {(['M', 'C', 'R', 'S'] as const).map((code) => (
              <li key={code} className="flex items-start gap-3">
                <span
                  className={`inline-flex h-6 w-7 shrink-0 items-center justify-center rounded font-data text-xs font-semibold ${TRAINING_CODE_META[code].badgeClass}`}
                >
                  {code}
                </span>
                <div>
                  <div className="font-semibold text-slate-900">
                    {code === 'M'
                      ? 'Mandatory'
                      : code === 'C'
                        ? 'Compulsory'
                        : code === 'R'
                          ? 'Recommended'
                          : 'Selected'}
                  </div>
                  <div className="text-slate-500">{TRAINING_CODE_META[code].description}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Sticky-Column Training Matrix */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
              {(['ALL', 'M', 'C', 'R', 'S'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCodeFilter(c)}
                  className={`rounded px-2.5 py-1 font-medium ${
                    codeFilter === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {c === 'ALL' ? 'All Codes' : c}
                </button>
              ))}
            </div>
          </div>
          {canEdit && (
            <span className="text-[11px] text-slate-500">
              Click any matrix cell to cycle code (— → M → C → R → S)
            </span>
          )}
        </div>

        <div className="hsse-scroll overflow-x-auto">
          <table className="w-full min-w-[1150px] border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="sticky left-0 z-10 min-w-[220px] bg-slate-50 px-3 py-2.5 shadow-[1px_0_0_#e2e8f0]">
                  Role / Position
                </th>
                <th className="px-2.5 py-2.5">Dept.</th>
                <th className="px-2.5 py-2.5 text-right">Compl.</th>
                <th className="px-2.5 py-2.5">Expiry</th>
                {TRAINING_PACKAGES.map((pkg) => (
                  <th
                    key={pkg.key}
                    title={pkg.label}
                    className="whitespace-nowrap px-2 py-2.5 text-center"
                  >
                    {pkg.shortLabel}
                  </th>
                ))}
                {canEdit && <th className="px-2.5 py-2.5 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={TRAINING_PACKAGES.length + (canEdit ? 5 : 4)}
                    className="px-6 py-12 text-center text-slate-500"
                  >
                    No training roles match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const pct =
                    r.headcount > 0 ? Math.round((r.completedCount / r.headcount) * 100) : 0;
                  return (
                    <tr key={r.id || r.roleTitle} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 bg-white px-3 py-2 shadow-[1px_0_0_#e2e8f0]">
                        <div className="font-medium text-slate-900">{r.roleTitle}</div>
                        <div className="text-[11px] text-slate-500">{r.companyType}</div>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-slate-600">
                        {r.department}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right font-data">
                        <span
                          className={
                            pct >= 90
                              ? 'text-emerald-700 font-semibold'
                              : pct >= 70
                                ? 'text-amber-700 font-semibold'
                                : 'text-red-700 font-semibold'
                          }
                        >
                          {pct}%
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 font-data text-slate-600">
                        {r.nearestExpiry || '—'}
                      </td>
                      {TRAINING_PACKAGES.map((pkg) => {
                        const code = (r.requirements?.[pkg.key] || '') as TrainingCode;
                        const meta = code ? TRAINING_CODE_META[code] : null;
                        return (
                          <td key={pkg.key} className="px-1 py-1.5 text-center">
                            <button
                              type="button"
                              disabled={!canEdit}
                              onClick={() => cycleCode(r, pkg.key)}
                              className={`inline-flex h-7 w-8 items-center justify-center rounded font-data text-[11px] font-semibold transition-colors ${
                                meta
                                  ? meta.badgeClass
                                  : 'bg-slate-50 text-slate-300 hover:bg-slate-100'
                              } ${!canEdit ? 'cursor-default' : ''}`}
                              title={meta ? `${pkg.label}: ${meta.description}` : pkg.label}
                            >
                              {code || '·'}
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
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Role Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Update Role & Training Codes' : 'Add Personnel Role'}
        subtitle="HSE Training Matrix"
        wide
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSave(
              {
                ...form,
                headcount: Number(form.headcount) || 0,
                completedCount: Number(form.completedCount) || 0,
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
              <label className="mb-1 block font-medium text-slate-700">Role / Position Title</label>
              <input
                required
                value={form.roleTitle}
                onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Department</label>
              <input
                required
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Company</label>
              <input
                value={form.companyType}
                onChange={(e) => setForm({ ...form, companyType: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Headcount</label>
              <input
                type="number"
                min={0}
                value={form.headcount}
                onChange={(e) => setForm({ ...form, headcount: Number(e.target.value) || 0 })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Completed</label>
              <input
                type="number"
                min={0}
                value={form.completedCount}
                onChange={(e) =>
                  setForm({ ...form, completedCount: Number(e.target.value) || 0 })
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Nearest Expiry</label>
              <input
                type="date"
                value={form.nearestExpiry}
                onChange={(e) => setForm({ ...form, nearestExpiry: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <h4 className="mb-3 font-semibold text-slate-900">Training Package Requirements</h4>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {TRAINING_PACKAGES.map((pkg) => (
                <div key={pkg.key}>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    {pkg.label}
                  </label>
                  <select
                    value={form.requirements?.[pkg.key] || ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        requirements: {
                          ...(form.requirements || {}),
                          [pkg.key]: e.target.value as TrainingCode,
                        },
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 font-data"
                  >
                    <option value="">— Not Required</option>
                    <option value="M">M — Mandatory</option>
                    <option value="C">C — Compulsory</option>
                    <option value="R">R — Recommended</option>
                    <option value="S">S — Selected</option>
                  </select>
                </div>
              ))}
            </div>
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
              Save Role Matrix
            </button>
          </div>
        </form>
      </SlideDrawer>

      <ExcelUploadModal<TrainingRoleRecord>
        open={uploadOpen}
        title="Bulk Upload HSE Training Matrix (.xlsx)"
        subtitle="Auto-maps role columns and competency legend codes (M / C / R / S)"
        templateFilename="HSE_Training_Matrix_Template.xlsx"
        templateSheetName="Training Matrix"
        templateHeaders={TRAINING_TEMPLATE_HEADERS}
        templateSampleRow={[
          'Offshore Installation Manager',
          'Operations',
          'COMPANY',
          2,
          2,
          '2027-08-15',
          ...TRAINING_PACKAGES.map((_, idx) => (idx < 4 ? 'M' : idx < 7 ? 'C' : 'R')),
        ]}
        preferredSheetHints={['training', 'matrix', 'competency']}
        previewColumns={[
          { key: 'roleTitle', label: 'Role / Position' },
          { key: 'department', label: 'Department' },
          { key: 'companyType', label: 'Company' },
          { key: 'headcount', label: 'Headcount' },
          { key: 'completedCount', label: 'Completed' },
          { key: 'nearestExpiry', label: 'Nearest Expiry' },
        ]}
        parseSheet={(rows) => parseTrainingRows(rows)}
        onImport={onBulkImport}
        onClose={() => setUploadOpen(false)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Move Training Role to Trash"
        description={`Move "${deleteTarget?.roleTitle}" to Admin Trash?`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget?.id) await onDelete(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
