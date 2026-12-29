import React, { useEffect, useMemo, useState } from 'react';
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
import { computeMocRows, computeMocSummary } from '../../lib/calculations';
import { exportToCsv } from '../../lib/exportCsv';
import { MOC_TEMPLATE_HEADERS, parseMocRows } from '../../lib/excelParsers';
import type {
  AppSettings,
  MocChangeType,
  MocRecord,
  MocRiskLevel,
  MocStatus,
} from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { ExcelUploadModal } from '../ExcelUploadModal';
import { SlideDrawer } from '../SlideDrawer';

interface MocModuleProps {
  mocRecords: MocRecord[];
  settings: AppSettings;
  canEdit: boolean;
  canDelete: boolean;
  isAdmin: boolean;
  globalSearch: string;
  onSaveMoc: (rec: MocRecord, id?: string) => Promise<void>;
  onBulkImport: (recs: MocRecord[]) => Promise<void>;
  onDeleteMoc: (id: string) => Promise<void>;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

const EMPTY_MOC: MocRecord = {
  mocNumber: '',
  title: '',
  category: 'Process / Engineering',
  changeType: 'Permanent',
  area: 'SEPAT-A Topside',
  initiator: '',
  reviewer: '',
  dateRaised: new Date().toISOString().slice(0, 10),
  targetDate: '',
  closedDate: '',
  status: 'Under Review',
  riskLevel: 'Medium',
  remarks: '',
};

export const MocModule: React.FC<MocModuleProps> = ({
  mocRecords,
  settings,
  canEdit,
  canDelete,
  isAdmin,
  globalSearch,
  onSaveMoc,
  onBulkImport,
  onDeleteMoc,
  onUpdateSettings,
}) => {
  const [tab, setTab] = useState<'summary' | 'register'>('summary');
  const [thresholdDraft, setThresholdDraft] = useState(settings.mocOverdueDays);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editId, setEditId] = useState<string | undefined>();
  const [form, setForm] = useState<MocRecord>(EMPTY_MOC);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  useEffect(() => {
    setThresholdDraft(settings.mocOverdueDays);
  }, [settings.mocOverdueDays]);

  const computed = useMemo(
    () => computeMocRows(mocRecords, settings.mocOverdueDays),
    [mocRecords, settings.mocOverdueDays],
  );
  const summary = useMemo(() => computeMocSummary(computed), [computed]);

  const q = globalSearch.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      computed.filter(
        (r) =>
          !q ||
          [r.mocNumber, r.title, r.category, r.area, r.status, r.initiator]
            .join(' ')
            .toLowerCase()
            .includes(q),
      ),
    [computed, q],
  );

  const byStatus = useMemo(() => {
    const map = new Map<string, number>();
    computed.forEach((r) => map.set(r.status, (map.get(r.status) || 0) + 1));
    return Array.from(map.entries()).map(([name, count]) => ({
      name: name.replace('Approved - Pending Implementation', 'Approved (Pending)'),
      count,
    }));
  }, [computed]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    computed.forEach((r) => map.set(r.category, (map.get(r.category) || 0) + 1));
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [computed]);

  const ageing = useMemo(() => {
    const buckets: Array<'0-30 days' | '31-60 days' | '61-90 days' | '>90 days'> = [
      '0-30 days',
      '31-60 days',
      '61-90 days',
      '>90 days',
    ];
    return buckets.map((b) => ({
      bucket: b,
      count: computed.filter((r) => r.isOpen && r.ageingBucket === b).length,
    }));
  }, [computed]);

  const byType = useMemo(() => {
    const types: MocChangeType[] = ['Permanent', 'Temporary', 'Emergency'];
    return types.map((t) => ({
      name: t,
      count: computed.filter((r) => r.changeType === t).length,
    }));
  }, [computed]);

  const handleExport = () => {
    exportToCsv(
      'MOC_Register.csv',
      [
        'MOC Number',
        'Title',
        'Category',
        'Change Type',
        'Area',
        'Date Raised',
        'Closed Date',
        'Status',
        'Days Open',
        'Ageing Bucket',
        'Overdue Status',
      ],
      filtered.map((r) => [
        r.mocNumber,
        r.title,
        r.category,
        r.changeType,
        r.area,
        r.dateRaised,
        r.closedDate,
        r.status,
        r.daysOpen,
        r.ageingBucket,
        r.overdueStatus,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Management of Change (MOC)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            MOC Register & Summary · Real-time ageing & overdue threshold tracking
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => setTab('summary')}
              className={`rounded px-3 py-1.5 text-xs font-medium ${
                tab === 'summary' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              MOC Summary
            </button>
            <button
              type="button"
              onClick={() => setTab('register')}
              className={`rounded px-3 py-1.5 text-xs font-medium ${
                tab === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              MOC Register
            </button>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#0284C7] bg-white px-3.5 py-2 text-xs font-medium text-[#0284C7] hover:bg-sky-50"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditId(undefined);
                  setForm({
                    ...EMPTY_MOC,
                    mocNumber: `MOC-2026-${String(mocRecords.length + 1).padStart(3, '0')}`,
                  });
                  setDrawerOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0369A1]"
              >
                <Plus className="h-3.5 w-3.5" />
                + Add Record (Manual)
              </button>
            </>
          )}
        </div>
      </div>

      {/* Threshold bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs">
        <div className="text-slate-600">
          Overdue Ageing Threshold:{' '}
          <span className="font-data font-semibold text-slate-900">
            {settings.mocOverdueDays} days
          </span>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={365}
              value={thresholdDraft}
              onChange={(e) => setThresholdDraft(Number(e.target.value) || 30)}
              className="w-20 rounded border border-slate-300 px-2 py-1 font-data"
            />
            <button
              type="button"
              onClick={() => onUpdateSettings({ mocOverdueDays: thresholdDraft })}
              className="rounded bg-[#0B192C] px-3 py-1 font-medium text-white hover:bg-[#132742]"
            >
              Update Threshold
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-7">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">Total MOC</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-900">{summary.total}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">Open</div>
          <div className="mt-1 font-data text-2xl font-semibold text-[#0284C7]">{summary.openCount}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">Overdue</div>
          <div className="mt-1 font-data text-2xl font-semibold text-red-600">{summary.overdueCount}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">Overdue %</div>
          <div className="mt-1 font-data text-2xl font-semibold text-red-600">{summary.overduePct}%</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">Avg Age (Open)</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-900">{summary.avgAgeOpen}d</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">Approved Awaiting</div>
          <div className="mt-1 font-data text-2xl font-semibold text-amber-600">{summary.approvedAwaiting}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">Closed</div>
          <div className="mt-1 font-data text-2xl font-semibold text-emerald-600">{summary.closedCount}</div>
        </div>
      </div>

      {tab === 'summary' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">MOC by Status</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byStatus} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0B192C" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Open Ageing Profile</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ageing}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {ageing.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={
                          entry.bucket === '0-30 days'
                            ? '#10B981'
                            : entry.bucket === '31-60 days'
                              ? '#F59E0B'
                              : '#EF4444'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">MOC by Category</h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0284C7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">MOC by Change Type</h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byType}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0EA5E9" radius={[4, 4, 0, 0]} maxBarSize={56} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="hsse-scroll overflow-x-auto">
            <table className="w-full min-w-[1150px] border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-3 py-2.5">MOC No.</th>
                  <th className="px-3 py-2.5">Title</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Area</th>
                  <th className="px-3 py-2.5">Date Raised</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Days Open</th>
                  <th className="px-3 py-2.5">Ageing Bucket</th>
                  <th className="px-3 py-2.5">Overdue Status</th>
                  {canEdit && <th className="px-3 py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 11 : 10} className="px-6 py-12 text-center text-slate-500">
                      No MOC records found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r.id || r.mocNumber} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-3 py-2.5 font-data font-medium text-[#0284C7]">
                        {r.mocNumber}
                      </td>
                      <td className="max-w-[240px] px-3 py-2.5 font-medium text-slate-900">
                        {r.title}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{r.category}</td>
                      <td className="px-3 py-2.5 text-slate-700">{r.changeType}</td>
                      <td className="px-3 py-2.5 text-slate-600">{r.area}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data text-slate-600">
                        {r.dateRaised}
                      </td>
                      <td className="px-3 py-2.5 text-slate-800">{r.status}</td>
                      <td className="px-3 py-2.5 text-right font-data font-medium">{r.daysOpen}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data text-slate-600">
                        {r.ageingBucket}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold">
                        {r.overdueStatus === 'OVERDUE' ? (
                          <span className="text-red-700">OVERDUE</span>
                        ) : r.overdueStatus === 'On track' ? (
                          <span className="text-emerald-700">On track</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditId(r.id);
                              setForm({
                                mocNumber: r.mocNumber,
                                title: r.title,
                                category: r.category,
                                changeType: r.changeType,
                                area: r.area,
                                initiator: r.initiator,
                                reviewer: r.reviewer,
                                dateRaised: r.dateRaised,
                                targetDate: r.targetDate,
                                closedDate: r.closedDate,
                                status: r.status,
                                riskLevel: r.riskLevel,
                                remarks: r.remarks,
                              });
                              setDrawerOpen(true);
                            }}
                            className="mr-1 rounded p-1 text-slate-500 hover:bg-slate-200/70"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          {canDelete && r.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ id: r.id!, label: r.mocNumber })}
                              className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Move to Trash (Admin only)"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manual Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editId ? 'Update MOC Record' : 'Raise New MOC'}
        subtitle="Days Open, Ageing Bucket, and Overdue Status recalculate automatically"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveMoc({ ...form, updatedAt: new Date().toISOString() }, editId);
            setDrawerOpen(false);
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">MOC Number</label>
              <input
                required
                value={form.mocNumber}
                onChange={(e) => setForm({ ...form, mocNumber: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Change Type</label>
              <select
                value={form.changeType}
                onChange={(e) =>
                  setForm({ ...form, changeType: e.target.value as MocChangeType })
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              >
                <option value="Permanent">Permanent</option>
                <option value="Temporary">Temporary</option>
                <option value="Emergency">Emergency</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Title</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Category</label>
              <input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Risk Level</label>
              <select
                value={form.riskLevel}
                onChange={(e) =>
                  setForm({ ...form, riskLevel: e.target.value as MocRiskLevel })
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as MocStatus })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            >
              <option value="Draft">Draft</option>
              <option value="Under Review">Under Review</option>
              <option value="Approved - Pending Implementation">
                Approved - Pending Implementation
              </option>
              <option value="Implementing">Implementing</option>
              <option value="Closed">Closed</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Date Raised</label>
              <input
                type="date"
                required
                value={form.dateRaised}
                onChange={(e) => setForm({ ...form, dateRaised: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Target Date</label>
              <input
                type="date"
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Closed Date</label>
              <input
                type="date"
                value={form.closedDate}
                onChange={(e) => setForm({ ...form, closedDate: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Area / Facility</label>
              <input
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Initiator</label>
              <input
                value={form.initiator}
                onChange={(e) => setForm({ ...form, initiator: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Remarks</label>
            <textarea
              rows={3}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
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
              Save MOC
            </button>
          </div>
        </form>
      </SlideDrawer>

      <ExcelUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Bulk Upload MOC Register (.xlsx)"
        subtitle="MOC and Scheduled Waste Tracker.xlsx · MOC Register"
        templateFilename="MOC_Register_Template.xlsx"
        templateSheetName="MOC Register"
        templateHeaders={MOC_TEMPLATE_HEADERS}
        templateSampleRow={[
          'MOC-2026-101',
          'Temporary Bypass of Valve V-101',
          'Process / Engineering',
          'Temporary',
          'SEPAT-A',
          'Engineer Name',
          'Process Lead',
          '2026-12-01',
          '2027-01-15',
          '',
          'Under Review',
          'Medium',
          'Sample remarks',
        ]}
        preferredSheetHints={['MOC Register', 'MOC']}
        previewColumns={[
          { key: 'mocNumber', label: 'MOC No.' },
          { key: 'title', label: 'Title' },
          { key: 'category', label: 'Category' },
          { key: 'changeType', label: 'Type' },
          { key: 'dateRaised', label: 'Date Raised' },
          { key: 'status', label: 'Status' },
        ]}
        parseSheet={(rows) => parseMocRows(rows)}
        onImport={onBulkImport}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Move MOC to Trash"
        description={`Move ${deleteTarget?.label} to Admin Trash?`}
        confirmLabel="Move to Trash"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) await onDeleteMoc(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
