import React, { useMemo, useState } from 'react';
import { Download, Edit2, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeIncidentSummary, isSubmissionLate } from '../../lib/calculations';
import { exportToCsv } from '../../lib/exportCsv';
import { INCIDENT_TEMPLATE_HEADERS, parseIncidentRows } from '../../lib/excelParsers';
import type { IncidentRecord } from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { ExcelUploadModal } from '../ExcelUploadModal';
import { SlideDrawer } from '../SlideDrawer';

interface IncidentsModuleProps {
  records: IncidentRecord[];
  canEdit: boolean;
  canDelete: boolean;
  globalSearch: string;
  onSave: (record: IncidentRecord, id?: string) => Promise<void>;
  onBulkImport: (records: IncidentRecord[]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const EMPTY_FORM: IncidentRecord = {
  no: 1,
  incidentDate: new Date().toISOString().slice(0, 10),
  incidentTime: '09:00',
  referenceNumber: '',
  fieldAbv: 'SPT',
  location: '',
  locationType: 'Offshore Platform',
  typeOfWork: 'Maintenance',
  deadline: '',
  submission: '',
  directCause: '',
  directCauseSubCategory: '',
  activityInvolved: '',
  executiveSummary: '',
  operationPhase: 'Production',
  areaOfIncident: '',
  psmRelated: 'No',
  companyImpacted: 0,
  contractorImpacted: 0,
  thirdPartyImpacted: 0,
};

const CHART_COLORS = ['#0284C7', '#0B192C', '#10B981', '#F59E0B', '#EF4444', '#64748B'];

export const IncidentsModule: React.FC<IncidentsModuleProps> = ({
  records,
  canEdit,
  canDelete,
  globalSearch,
  onSave,
  onBulkImport,
  onDelete,
}) => {
  const [search, setSearch] = useState('');
  const [psmFilter, setPsmFilter] = useState<'ALL' | 'Yes' | 'No'>('ALL');
  const [phaseFilter, setPhaseFilter] = useState('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState<IncidentRecord>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<IncidentRecord | null>(null);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const phases = useMemo(() => {
    const s = new Set<string>();
    records.forEach((r) => r.operationPhase && s.add(r.operationPhase));
    return Array.from(s).sort();
  }, [records]);

  const filtered = useMemo(() => {
    return records
      .filter((r) => {
        if (psmFilter !== 'ALL' && r.psmRelated !== psmFilter) return false;
        if (phaseFilter !== 'ALL' && r.operationPhase !== phaseFilter) return false;
        if (!effectiveSearch) return true;
        return [
          r.referenceNumber,
          r.fieldAbv,
          r.location,
          r.directCause,
          r.directCauseSubCategory,
          r.activityInvolved,
          r.executiveSummary,
        ]
          .join(' ')
          .toLowerCase()
          .includes(effectiveSearch);
      })
      .sort((a, b) => (b.no || 0) - (a.no || 0));
  }, [records, psmFilter, phaseFilter, effectiveSearch]);

  const summary = computeIncidentSummary(filtered);

  const causeData = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((r) => {
      const k = r.directCause || 'Unspecified';
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [filtered]);

  const personnelData = [
    { name: 'COMPANY', value: summary.companyTotal },
    { name: 'Contractor', value: summary.contractorTotal },
    { name: '3rd Party', value: summary.thirdPartyTotal },
  ].filter((d) => d.value > 0);

  const trendData = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((r) => {
      const m = r.incidentDate ? r.incidentDate.slice(0, 7) : 'Unknown';
      map.set(m, (map.get(m) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, count]) => ({ month, count }));
  }, [filtered]);

  const locationData = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((r) => {
      const k = r.locationType || 'Other';
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [filtered]);

  const openNew = () => {
    const nextNo = records.reduce((max, r) => Math.max(max, Number(r.no) || 0), 0) + 1;
    setEditingId(undefined);
    setForm({
      ...EMPTY_FORM,
      no: nextNo,
      referenceNumber: `INC-2026-${String(nextNo).padStart(3, '0')}`,
    });
    setDrawerOpen(true);
  };

  const openEdit = (rec: IncidentRecord) => {
    setEditingId(rec.id);
    setForm({ ...rec });
    setDrawerOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(
        {
          ...form,
          no: Number(form.no) || 0,
          companyImpacted: Number(form.companyImpacted) || 0,
          contractorImpacted: Number(form.contractorImpacted) || 0,
          thirdPartyImpacted: Number(form.thirdPartyImpacted) || 0,
          updatedAt: new Date().toISOString(),
        },
        editingId,
      );
      setDrawerOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    exportToCsv(
      'HSE_Incident_Consolidation_Report.csv',
      INCIDENT_TEMPLATE_HEADERS,
      filtered.map((r) => [
        r.no,
        r.incidentDate,
        r.incidentTime,
        r.referenceNumber,
        r.fieldAbv,
        r.location,
        r.locationType,
        r.typeOfWork,
        r.deadline,
        r.submission,
        r.directCause,
        r.directCauseSubCategory,
        r.activityInvolved,
        r.executiveSummary,
        r.operationPhase,
        r.areaOfIncident,
        r.psmRelated,
        r.companyImpacted,
        r.contractorImpacted,
        r.thirdPartyImpacted,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            HSE Incident Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Consolidation Report · HSE Incident.xlsx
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
                onClick={openNew}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0369A1]"
              >
                <Plus className="h-3.5 w-3.5" />
                + Add Record (Manual)
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Incidents</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-900">
            {summary.total}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">PSM-Related</div>
          <div className="mt-1 font-data text-2xl font-semibold text-amber-600">
            {summary.psmCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Late Submissions</div>
          <div className="mt-1 font-data text-2xl font-semibold text-red-600">
            {summary.lateCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">COMPANY / Contractor</div>
          <div className="mt-1 font-data text-xl font-semibold text-slate-900">
            {summary.companyTotal} / {summary.contractorTotal}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">3rd Party Impacted</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-900">
            {summary.thirdPartyTotal}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Direct Cause Breakdown</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={causeData} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0284C7" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Monthly Incident Trend</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="#0B192C" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Personnel Impacted Split</h2>
          <div className="h-56">
            {personnelData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No impacted personnel recorded
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={personnelData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {personnelData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter incidents..."
                className="w-56 rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-[#0284C7] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
              {(['ALL', 'Yes', 'No'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setPsmFilter(v)}
                  className={`rounded px-2.5 py-1 text-xs font-medium ${
                    psmFilter === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {v === 'ALL' ? 'All PSM' : `PSM: ${v}`}
                </button>
              ))}
            </div>

            <select
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="ALL">All Phases</option>
              {phases.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="text-xs text-slate-500">
            {locationData.map((l) => `${l.name}: ${l.count}`).join(' · ')}
          </div>
        </div>

        <div className="hsse-scroll overflow-x-auto">
          <table className="w-full min-w-[1380px] border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <tr className="border-b border-slate-200">
                <th className="px-3 py-2.5">No</th>
                <th className="px-3 py-2.5">Date / Time</th>
                <th className="px-3 py-2.5">Reference No.</th>
                <th className="px-3 py-2.5">Field / ABV</th>
                <th className="px-3 py-2.5">Location</th>
                <th className="px-3 py-2.5">Type of Work</th>
                <th className="px-3 py-2.5">Deadline</th>
                <th className="px-3 py-2.5">Submission</th>
                <th className="px-3 py-2.5">Direct Cause & Sub-Cat</th>
                <th className="px-3 py-2.5">Activity / Summary</th>
                <th className="px-3 py-2.5">Phase / Area</th>
                <th className="px-3 py-2.5">PSM</th>
                <th className="px-3 py-2.5 text-right">COMPANY</th>
                <th className="px-3 py-2.5 text-right">Contractor</th>
                <th className="px-3 py-2.5 text-right">3rd Party</th>
                {canEdit && <th className="px-3 py-2.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={canEdit ? 16 : 15} className="px-6 py-12 text-center text-slate-500">
                    No incident records match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const late = isSubmissionLate(row.deadline, row.submission);
                  return (
                    <tr key={row.id || row.referenceNumber} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-data text-slate-600">{row.no}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data">
                        <div className="text-slate-900">{row.incidentDate}</div>
                        <div className="text-[11px] text-slate-500">{row.incidentTime}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data font-medium text-[#0284C7]">
                        {row.referenceNumber}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                        {row.fieldAbv || '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-slate-900">{row.location}</div>
                        <div className="text-[11px] text-slate-500">{row.locationType}</div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{row.typeOfWork}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data text-slate-600">
                        {row.deadline || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data">
                        <span className={late ? 'font-semibold text-red-700' : 'text-emerald-700'}>
                          {row.submission || 'Pending'}
                        </span>
                        {late && <div className="text-[10px] font-medium text-red-600">Late</div>}
                      </td>
                      <td className="max-w-[190px] px-3 py-2.5">
                        <div className="truncate font-medium text-slate-900">{row.directCause}</div>
                        <div className="truncate text-[11px] text-slate-500">
                          {row.directCauseSubCategory}
                        </div>
                      </td>
                      <td className="max-w-[200px] px-3 py-2.5">
                        <div className="truncate font-medium text-slate-800">
                          {row.activityInvolved}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {row.executiveSummary}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="text-slate-900">{row.operationPhase}</div>
                        <div className="text-[11px] text-slate-500">{row.areaOfIncident}</div>
                      </td>
                      <td className="px-3 py-2.5 font-medium">
                        <span className={row.psmRelated === 'Yes' ? 'text-amber-700' : 'text-slate-500'}>
                          {row.psmRelated}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-data">{row.companyImpacted}</td>
                      <td className="px-3 py-2.5 text-right font-data">{row.contractorImpacted}</td>
                      <td className="px-3 py-2.5 text-right font-data">{row.thirdPartyImpacted}</td>
                      {canEdit && (
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="mr-1 rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                            title="Edit Incident"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          {canDelete && row.id && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              title="Move to Trash (Admin only)"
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

      {/* Add/Edit Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Update Incident Record' : 'Add HSE Incident Record'}
        subtitle="HSE Incident.xlsx · Consolidation Report"
        wide
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">No</label>
              <input
                type="number"
                required
                value={form.no}
                onChange={(e) => setForm({ ...form, no: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Incident Date</label>
              <input
                type="date"
                required
                value={form.incidentDate}
                onChange={(e) => setForm({ ...form, incidentDate: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Incident Time</label>
              <input
                type="time"
                value={form.incidentTime}
                onChange={(e) => setForm({ ...form, incidentTime: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Reference Number</label>
              <input
                type="text"
                required
                value={form.referenceNumber}
                onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Field / ABV</label>
              <input
                type="text"
                value={form.fieldAbv}
                onChange={(e) => setForm({ ...form, fieldAbv: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">PSM Related</label>
              <select
                value={form.psmRelated}
                onChange={(e) =>
                  setForm({ ...form, psmRelated: e.target.value as IncidentRecord['psmRelated'] })
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              >
                <option value="No">No</option>
                <option value="Yes">Yes</option>
                <option value="N/A">N/A</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Location</label>
              <input
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Location Type</label>
              <input
                type="text"
                value={form.locationType}
                onChange={(e) => setForm({ ...form, locationType: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Type of Work</label>
              <input
                type="text"
                value={form.typeOfWork}
                onChange={(e) => setForm({ ...form, typeOfWork: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Type of Operation/Phase</label>
              <input
                type="text"
                value={form.operationPhase}
                onChange={(e) => setForm({ ...form, operationPhase: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Deadline</label>
              <input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Submission</label>
              <input
                type="date"
                value={form.submission}
                onChange={(e) => setForm({ ...form, submission: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Direct Cause</label>
              <input
                type="text"
                value={form.directCause}
                onChange={(e) => setForm({ ...form, directCause: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                Direct Cause Sub Category
              </label>
              <input
                type="text"
                value={form.directCauseSubCategory}
                onChange={(e) => setForm({ ...form, directCauseSubCategory: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Activity Involved</label>
              <input
                type="text"
                value={form.activityInvolved}
                onChange={(e) => setForm({ ...form, activityInvolved: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Area of Incident</label>
              <input
                type="text"
                value={form.areaOfIncident}
                onChange={(e) => setForm({ ...form, areaOfIncident: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-700">Executive Summary</label>
            <textarea
              rows={3}
              value={form.executiveSummary}
              onChange={(e) => setForm({ ...form, executiveSummary: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">COMPANY</label>
              <input
                type="number"
                min={0}
                value={form.companyImpacted}
                onChange={(e) =>
                  setForm({ ...form, companyImpacted: Number(e.target.value) || 0 })
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Contractor</label>
              <input
                type="number"
                min={0}
                value={form.contractorImpacted}
                onChange={(e) =>
                  setForm({ ...form, contractorImpacted: Number(e.target.value) || 0 })
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">3rd Party</label>
              <input
                type="number"
                min={0}
                value={form.thirdPartyImpacted}
                onChange={(e) =>
                  setForm({ ...form, thirdPartyImpacted: Number(e.target.value) || 0 })
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#0284C7] px-4 py-2 font-medium text-white hover:bg-[#0369A1] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Incident'}
            </button>
          </div>
        </form>
      </SlideDrawer>

      <ExcelUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Bulk Upload HSE Incidents (.xlsx)"
        subtitle="HSE Incident.xlsx · Consolidation Report (COMPANY, Contractor, 3rd Party)"
        templateFilename="HSE_Incident_Template.xlsx"
        templateSheetName="Consolidation Report"
        templateHeaders={INCIDENT_TEMPLATE_HEADERS}
        templateSampleRow={[
          1,
          '2026-12-15',
          '10:00',
          'INC-2026-101',
          'SPT',
          'SEPAT-A Process Deck',
          'Offshore Platform',
          'Maintenance',
          '2026-12-22',
          '2026-12-20',
          'Substandard Condition',
          'Guard Missing',
          'Pump Inspection',
          'Sample executive summary',
          'Production',
          'Module P1',
          'No',
          0,
          1,
          0,
        ]}
        preferredSheetHints={['Consolidation', 'Incident']}
        previewColumns={[
          { key: 'referenceNumber', label: 'Ref No.' },
          { key: 'incidentDate', label: 'Date' },
          { key: 'fieldAbv', label: 'Field' },
          { key: 'location', label: 'Location' },
          { key: 'directCause', label: 'Direct Cause' },
          { key: 'companyImpacted', label: 'COMPANY' },
          { key: 'contractorImpacted', label: 'Contractor' },
          { key: 'thirdPartyImpacted', label: '3rd Party' },
        ]}
        parseSheet={(rows) => parseIncidentRows(rows)}
        onImport={onBulkImport}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Move Incident to Trash"
        description={`Move incident ${deleteTarget?.referenceNumber} to Admin Trash? You can undo or permanently purge it from the Trash tab.`}
        confirmLabel="Move to Trash"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget?.id) await onDelete(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
