import React, { useMemo, useState } from 'react';
import { BookOpen, Download, Edit2, Plus, Trash2, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computePerformanceTotal, hydratePerformanceRow } from '../../lib/calculations';
import { parsePerformanceRows, PERF_TEMPLATE_HEADERS } from '../../lib/excelParsers';
import { exportToCsv } from '../../lib/exportCsv';
import type { HsePerformanceRecord, KpiDefinitionRecord } from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { ExcelUploadModal } from '../ExcelUploadModal';
import { SlideDrawer } from '../SlideDrawer';

interface PerformanceModuleProps {
  records: HsePerformanceRecord[];
  kpiDefs: KpiDefinitionRecord[];
  canEdit: boolean;
  canDelete: boolean;
  globalSearch: string;
  onSave: (record: HsePerformanceRecord, id?: string) => Promise<void>;
  onBulkImport: (rows: HsePerformanceRecord[]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSaveKpiDef: (def: KpiDefinitionRecord, id?: string) => Promise<void>;
}

const EMPTY_PERF: HsePerformanceRecord = {
  no: '',
  category: 'General',
  indicator: '',
  subIndicator: '',
  company: 0,
  contractor: 0,
  total: 0,
  ytd: 0,
  targetFrequency: 'Monthly',
  sourceBasis: 'SMSB / OSEH / TTNT / CMHI Monthly Report',
  kpiRefNo: '',
};

const EMPTY_DEF: KpiDefinitionRecord = {
  fpsoNo: '',
  category: 'General',
  indicator: '',
  definition: '',
  targetFrequency: 'Monthly',
  consolidatedNo: '',
};

export const PerformanceModule: React.FC<PerformanceModuleProps> = ({
  records,
  kpiDefs,
  canEdit,
  canDelete,
  globalSearch,
  onSave,
  onBulkImport,
  onDelete,
  onSaveKpiDef,
}) => {
  const [subView, setSubView] = useState<'consolidated' | 'definitions'>('consolidated');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [defDrawerOpen, setDefDrawerOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form, setForm] = useState<HsePerformanceRecord>(EMPTY_PERF);
  const [defForm, setDefForm] = useState<KpiDefinitionRecord>(EMPTY_DEF);
  const [editingDefId, setEditingDefId] = useState<string | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<HsePerformanceRecord | null>(null);
  const [selectedDef, setSelectedDef] = useState<KpiDefinitionRecord | null>(null);

  const hydrated = useMemo(() => records.map(hydratePerformanceRow), [records]);

  const filtered = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return hydrated;
    return hydrated.filter((r) =>
      [r.no, r.category, r.indicator, r.subIndicator, r.sourceBasis].join(' ').toLowerCase().includes(q),
    );
  }, [hydrated, globalSearch]);

  const grouped = useMemo(() => {
    const map = new Map<string, HsePerformanceRecord[]>();
    filtered.forEach((r) => {
      const list = map.get(r.category) || [];
      list.push(r);
      map.set(r.category, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const findKpiDef = (row: HsePerformanceRecord) =>
    kpiDefs.find((d) => d.consolidatedNo === row.no || d.fpsoNo === row.kpiRefNo);

  const manHours = hydrated.find((r) => r.indicator.toLowerCase().includes('man-hour'));
  const nearMiss = hydrated.find((r) => r.indicator.toLowerCase().includes('near miss'));
  const hipo = hydrated.find((r) => r.indicator.toLowerCase().includes('high potential'));
  const uauc = hydrated.find(
    (r) =>
      r.indicator.toLowerCase().includes('unsafe act') ||
      r.indicator.toLowerCase().includes('observation'),
  );

  const chartData = hydrated
    .filter((r) => !r.indicator.toLowerCase().includes('man-hour'))
    .slice(0, 8)
    .map((r) => ({
      name: r.indicator.length > 22 ? `${r.indicator.slice(0, 22)}…` : r.indicator,
      SMSB: r.company,
      Contractors: r.contractor,
    }));

  const handleExport = () => {
    if (subView === 'consolidated') {
      exportToCsv(
        'HSE_Performance_Consolidated.csv',
        [
          'No.',
          'Category',
          'Performance Indicator',
          'Sub-indicator / Measure',
          'Company (SMSB)',
          'Contractor (OSEH+TTNT+CMHI)',
          'Total',
          'YTD',
          'Target / Frequency',
          'Source / Basis',
        ],
        filtered.map((r) => [
          r.no,
          r.category,
          r.indicator,
          r.subIndicator,
          r.company,
          r.contractor,
          r.total,
          r.ytd,
          r.targetFrequency,
          r.sourceBasis,
        ]),
      );
    } else {
      exportToCsv(
        'KPI_Reference_Library.csv',
        ['FPSO No.', 'Category', 'Indicator', 'Definition', 'Target / Frequency', 'Consolidated No.'],
        kpiDefs.map((d) => [
          d.fpsoNo,
          d.category,
          d.indicator,
          d.definition,
          d.targetFrequency,
          d.consolidatedNo,
        ]),
      );
    }
  };

  const handleSavePerf = async (e: React.FormEvent) => {
    e.preventDefault();
    const company = Number(form.company) || 0;
    const contractor = Number(form.contractor) || 0;
    const total = computePerformanceTotal(company, contractor);
    await onSave(
      {
        ...form,
        company,
        contractor,
        total,
        ytd: Number(form.ytd) || total,
        updatedAt: new Date().toISOString(),
      },
      editingId,
    );
    setDrawerOpen(false);
  };

  const handleSaveDef = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveKpiDef(defForm, editingDefId);
    setDefDrawerOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            HSE Performance Report & KPIs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Company (SMSB) vs. Contractors (OSEH + TTNT + CMHI) · Auto-calculated Total
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
            <button
              type="button"
              onClick={() => setSubView('consolidated')}
              className={`rounded px-3 py-1.5 text-xs font-medium ${
                subView === 'consolidated'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Consolidated Report
            </button>
            <button
              type="button"
              onClick={() => setSubView('definitions')}
              className={`rounded px-3 py-1.5 text-xs font-medium ${
                subView === 'definitions'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              KPI Reference Library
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
          {canEdit && subView === 'consolidated' && (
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
                if (subView === 'consolidated') {
                  setEditingId(undefined);
                  setForm({ ...EMPTY_PERF, no: `1.${records.length + 1}` });
                  setDrawerOpen(true);
                } else {
                  setEditingDefId(undefined);
                  setDefForm(EMPTY_DEF);
                  setDefDrawerOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0369A1]"
            >
              <Plus className="h-3.5 w-3.5" />
              {subView === 'consolidated' ? 'Add Record (Manual)' : 'Add Definition'}
            </button>
          )}
        </div>
      </div>

      {/* Headline KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Total Project Man-hours</div>
          <div className="mt-1 font-data text-2xl font-semibold text-slate-900">
            {(manHours?.ytd || manHours?.total || 0).toLocaleString()}
          </div>
          <div className="mt-1 font-data text-[11px] text-slate-500">
            SMSB: {(manHours?.company || 0).toLocaleString()} · Contr:{' '}
            {(manHours?.contractor || 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Near Misses</div>
          <div className="mt-1 font-data text-2xl font-semibold text-amber-600">
            {nearMiss?.ytd || nearMiss?.total || 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Target: {nearMiss?.targetFrequency || 'Report All'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">High Potential (HiPo)</div>
          <div className="mt-1 font-data text-2xl font-semibold text-red-600">
            {hipo?.ytd || hipo?.total || 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Target: {hipo?.targetFrequency || '0'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">UAUC Observation Cards</div>
          <div className="mt-1 font-data text-2xl font-semibold text-[#0284C7]">
            {(uauc?.ytd || uauc?.total || 0).toLocaleString()}
          </div>
          <div className="mt-1 font-data text-[11px] text-slate-500">
            SMSB: {uauc?.company || 0} · Contr: {uauc?.contractor || 0}
          </div>
        </div>
      </div>

      {subView === 'consolidated' ? (
        <>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Company (SMSB) vs. Contractors (OSEH + TTNT + CMHI)
            </h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: -8, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    angle={-15}
                    textAnchor="end"
                    height={48}
                    tick={{ fontSize: 10 }}
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="SMSB" fill="#0B192C" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Contractors" fill="#0284C7" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="hsse-scroll overflow-x-auto">
              <table className="w-full min-w-[1050px] border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-3 py-2.5">No.</th>
                    <th className="px-3 py-2.5">Performance Indicator</th>
                    <th className="px-3 py-2.5">Sub-indicator / Measure</th>
                    <th className="px-3 py-2.5 text-right">Company (SMSB)</th>
                    <th className="px-3 py-2.5 text-right">Contractor</th>
                    <th className="px-3 py-2.5 text-right">Total (Auto)</th>
                    <th className="px-3 py-2.5 text-right">YTD</th>
                    <th className="px-3 py-2.5">Target / Freq.</th>
                    <th className="px-3 py-2.5">Source / Basis</th>
                    {canEdit && <th className="px-3 py-2.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {grouped.length === 0 ? (
                    <tr>
                      <td colSpan={canEdit ? 10 : 9} className="px-6 py-12 text-center text-slate-500">
                        No HSE performance KPIs recorded yet.
                      </td>
                    </tr>
                  ) : (
                    grouped.map(([category, rows]) => (
                      <React.Fragment key={category}>
                        <tr className="bg-slate-100/70">
                          <td
                            colSpan={canEdit ? 10 : 9}
                            className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-700"
                          >
                            {category}
                          </td>
                        </tr>
                        {rows.map((r) => {
                          const linked = findKpiDef(r);
                          return (
                            <tr key={r.id || r.no} className="hover:bg-slate-50/70">
                              <td className="px-3 py-2.5 font-data text-slate-600">{r.no}</td>
                              <td className="px-3 py-2.5 font-medium text-slate-900">
                                <div className="flex items-center gap-1.5">
                                  <span>{r.indicator}</span>
                                  {linked && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedDef(linked)}
                                      title="View KPI Definition"
                                      className="text-[#0284C7] hover:text-[#0369A1]"
                                    >
                                      <BookOpen className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">{r.subIndicator}</td>
                              <td className="px-3 py-2.5 text-right font-data">
                                {r.company.toLocaleString()}
                              </td>
                              <td className="px-3 py-2.5 text-right font-data">
                                {r.contractor.toLocaleString()}
                              </td>
                              <td className="px-3 py-2.5 text-right font-data font-semibold text-slate-900">
                                {r.total.toLocaleString()}
                              </td>
                              <td className="px-3 py-2.5 text-right font-data font-semibold text-[#0284C7]">
                                {r.ytd.toLocaleString()}
                              </td>
                              <td className="px-3 py-2.5 text-slate-700">{r.targetFrequency}</td>
                              <td className="max-w-[200px] truncate px-3 py-2.5 text-slate-500">
                                {r.sourceBasis}
                              </td>
                              {canEdit && (
                                <td className="whitespace-nowrap px-3 py-2.5 text-right">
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
                        })}
                      </React.Fragment>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="hsse-scroll overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-3">FPSO No.</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Indicator</th>
                  <th className="px-4 py-3">Definition</th>
                  <th className="px-4 py-3">Target / Frequency</th>
                  <th className="px-4 py-3">Consolidated No.</th>
                  {canEdit && <th className="px-4 py-3 text-right">Edit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kpiDefs.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 7 : 6} className="px-6 py-12 text-center text-slate-500">
                      No KPI definitions loaded yet.
                    </td>
                  </tr>
                ) : (
                  kpiDefs.map((d) => (
                    <tr key={d.id || d.fpsoNo} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-data font-medium text-slate-900">{d.fpsoNo}</td>
                      <td className="px-4 py-3 text-slate-600">{d.category}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{d.indicator}</td>
                      <td className="max-w-md px-4 py-3 leading-relaxed text-slate-600">
                        {d.definition}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{d.targetFrequency}</td>
                      <td className="px-4 py-3 font-data text-[#0284C7]">{d.consolidatedNo}</td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDefId(d.id);
                              setDefForm({ ...d });
                              setDefDrawerOpen(true);
                            }}
                            className="rounded p-1 text-slate-500 hover:bg-slate-200/70"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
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

      {/* KPI Record Drawer */}
      <SlideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Update Performance Indicator' : 'Add Performance Indicator'}
        subtitle="Total automatically computes as Company + Contractor"
      >
        <form onSubmit={handleSavePerf} className="space-y-4 text-xs">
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
            <label className="mb-1 block font-medium text-slate-700">Performance Indicator</label>
            <input
              required
              value={form.indicator}
              onChange={(e) => setForm({ ...form, indicator: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Sub-indicator / Measure</label>
            <input
              value={form.subIndicator}
              onChange={(e) => setForm({ ...form, subIndicator: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Company (SMSB)</label>
              <input
                type="number"
                value={form.company}
                onChange={(e) => {
                  const c = Number(e.target.value) || 0;
                  setForm({
                    ...form,
                    company: c,
                    total: computePerformanceTotal(c, form.contractor),
                  });
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Contractor</label>
              <input
                type="number"
                value={form.contractor}
                onChange={(e) => {
                  const ct = Number(e.target.value) || 0;
                  setForm({
                    ...form,
                    contractor: ct,
                    total: computePerformanceTotal(form.company, ct),
                  });
                }}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Total (Auto)</label>
              <input
                type="number"
                readOnly
                value={computePerformanceTotal(form.company, form.contractor)}
                className="w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-2 font-data font-semibold"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">YTD Cumulative</label>
              <input
                type="number"
                value={form.ytd}
                onChange={(e) => setForm({ ...form, ytd: Number(e.target.value) || 0 })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Target / Frequency</label>
              <input
                value={form.targetFrequency}
                onChange={(e) => setForm({ ...form, targetFrequency: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Source / Basis</label>
            <input
              value={form.sourceBasis}
              onChange={(e) => setForm({ ...form, sourceBasis: e.target.value })}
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
              Save Indicator
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* Definition Edit Drawer */}
      <SlideDrawer
        open={defDrawerOpen}
        onClose={() => setDefDrawerOpen(false)}
        title={editingDefId ? 'Edit KPI Definition' : 'Add KPI Definition'}
        subtitle="KPI Reference Library"
      >
        <form onSubmit={handleSaveDef} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">FPSO No.</label>
              <input
                required
                value={defForm.fpsoNo}
                onChange={(e) => setDefForm({ ...defForm, fpsoNo: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Consolidated No.</label>
              <input
                value={defForm.consolidatedNo}
                onChange={(e) => setDefForm({ ...defForm, consolidatedNo: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Category</label>
            <input
              required
              value={defForm.category}
              onChange={(e) => setDefForm({ ...defForm, category: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Indicator</label>
            <input
              required
              value={defForm.indicator}
              onChange={(e) => setDefForm({ ...defForm, indicator: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Definition</label>
            <textarea
              rows={4}
              required
              value={defForm.definition}
              onChange={(e) => setDefForm({ ...defForm, definition: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Target / Frequency</label>
            <input
              value={defForm.targetFrequency}
              onChange={(e) => setDefForm({ ...defForm, targetFrequency: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setDefDrawerOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0284C7] px-4 py-2 font-medium text-white hover:bg-[#0369A1]"
            >
              Save Definition
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* Definition Quick Viewer */}
      <SlideDrawer
        open={!!selectedDef}
        onClose={() => setSelectedDef(null)}
        title={`KPI Definition · ${selectedDef?.fpsoNo || ''}`}
        subtitle={selectedDef?.indicator}
      >
        {selectedDef && (
          <div className="space-y-4 text-sm">
            <div>
              <div className="text-xs font-medium text-slate-500">Category</div>
              <div className="mt-0.5 text-slate-900">{selectedDef.category}</div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Official Definition</div>
              <p className="mt-1 leading-relaxed text-slate-700">{selectedDef.definition}</p>
            </div>
            <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
              <div>
                <div className="text-xs font-medium text-slate-500">Target / Frequency</div>
                <div className="mt-0.5 font-medium text-slate-900">
                  {selectedDef.targetFrequency}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Consolidated Ref</div>
                <div className="mt-0.5 font-data font-medium text-[#0284C7]">
                  {selectedDef.consolidatedNo}
                </div>
              </div>
            </div>
          </div>
        )}
      </SlideDrawer>

      <ExcelUploadModal<HsePerformanceRecord>
        open={uploadOpen}
        title="Bulk Upload HSE Performance Report (.xlsx)"
        subtitle="Auto-maps Company & Contractor columns and calculates Total = Company + Contractor"
        templateFilename="HSE_Performance_Template.xlsx"
        templateSheetName="Performance"
        templateHeaders={PERF_TEMPLATE_HEADERS}
        templateSampleRow={[
          '1.1',
          'General',
          'Total Man-hours Worked',
          'Combined offshore & onshore',
          42500,
          128400,
          170900,
          'Monthly',
          'SMSB / Contractors Report',
          'FPSO-01',
        ]}
        preferredSheetHints={['performance', 'consolidated', 'kpi']}
        previewColumns={[
          { key: 'no', label: 'No.' },
          { key: 'category', label: 'Category' },
          { key: 'indicator', label: 'Indicator' },
          { key: 'company', label: 'Company' },
          { key: 'contractor', label: 'Contractor' },
          { key: 'total', label: 'Total (Auto)' },
        ]}
        parseSheet={(rows) => parsePerformanceRows(rows)}
        onImport={onBulkImport}
        onClose={() => setUploadOpen(false)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Move Performance KPI to Trash"
        description={`Move "${deleteTarget?.indicator}" to Admin Trash? You can restore it later.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget?.id) await onDelete(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
