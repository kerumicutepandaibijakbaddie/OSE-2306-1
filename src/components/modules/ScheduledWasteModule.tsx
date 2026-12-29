import React, { useEffect, useMemo, useState } from 'react';
import { Download, Edit2, Plus, Trash2, Upload } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeSwRows,
  computeSwSummaryForMonth,
  computeSwTrendForYear,
} from '../../lib/calculations';
import { exportToCsv } from '../../lib/exportCsv';
import { parseSwRows, SW_TEMPLATE_HEADERS } from '../../lib/excelParsers';
import type {
  AppSettings,
  SwMovementRecord,
  SwMovementType,
  SwRefDataRecord,
} from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { ExcelUploadModal } from '../ExcelUploadModal';
import { SlideDrawer } from '../SlideDrawer';

interface ScheduledWasteModuleProps {
  swMovements: SwMovementRecord[];
  swRefData: SwRefDataRecord[];
  settings: AppSettings;
  canEdit: boolean;
  canDelete: boolean;
  isAdmin: boolean;
  globalSearch: string;
  onSaveSw: (rec: SwMovementRecord, id?: string) => Promise<void>;
  onBulkImport: (recs: SwMovementRecord[]) => Promise<void>;
  onDeleteSw: (id: string) => Promise<void>;
  onSaveRef: (rec: SwRefDataRecord, id?: string) => Promise<void>;
  onDeleteRef: (id: string) => Promise<void>;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

const EMPTY_SW: SwMovementRecord = {
  entryNo: 1,
  date: new Date().toISOString().slice(0, 10),
  swCode: 'SW 305',
  movementType: 'Generation',
  quantityMt: 0,
  location: 'SEPAT SW Store',
  contractor: '',
  consignmentNote: '',
  remarks: '',
};

const EMPTY_REF: SwRefDataRecord = {
  swCode: '',
  description: '',
  typicalSource: '',
  hazardClass: '',
};

export const ScheduledWasteModule: React.FC<ScheduledWasteModuleProps> = ({
  swMovements,
  swRefData,
  settings,
  canEdit,
  canDelete,
  isAdmin,
  globalSearch,
  onSaveSw,
  onBulkImport,
  onDeleteSw,
  onSaveRef,
  onDeleteRef,
  onUpdateSettings,
}) => {
  const [tab, setTab] = useState<'summary' | 'register' | 'trend' | 'ref'>('summary');
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));
  const [swTargetDraft, setSwTargetDraft] = useState(settings.swDiversionTargetPct);
  const [swAlertDraft, setSwAlertDraft] = useState(settings.swStorageAlertDays);

  const [swDrawer, setSwDrawer] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [swEditId, setSwEditId] = useState<string | undefined>();
  const [swForm, setSwForm] = useState<SwMovementRecord>(EMPTY_SW);

  const [refDrawer, setRefDrawer] = useState(false);
  const [refEditId, setRefEditId] = useState<string | undefined>();
  const [refForm, setRefForm] = useState<SwRefDataRecord>(EMPTY_REF);

  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'sw' | 'ref';
    id: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    setSwTargetDraft(settings.swDiversionTargetPct);
    setSwAlertDraft(settings.swStorageAlertDays);
  }, [settings]);

  const computed = useMemo(
    () => computeSwRows(swMovements, swRefData, settings.swStorageAlertDays),
    [swMovements, swRefData, settings.swStorageAlertDays],
  );

  const availableMonths = useMemo(() => {
    const s = new Set<string>([selectedMonth, new Date().toISOString().slice(0, 7)]);
    computed.forEach((r) => r.month && s.add(r.month));
    return Array.from(s).sort();
  }, [computed, selectedMonth]);

  const availableYears = useMemo(() => {
    const s = new Set<string>([selectedYear, String(new Date().getFullYear())]);
    computed.forEach((r) => r.month && s.add(r.month.slice(0, 4)));
    return Array.from(s).sort();
  }, [computed, selectedYear]);

  const summary = useMemo(
    () => computeSwSummaryForMonth(computed, selectedMonth, settings.swDiversionTargetPct),
    [computed, selectedMonth, settings.swDiversionTargetPct],
  );
  const trend = useMemo(() => computeSwTrendForYear(computed, selectedYear), [computed, selectedYear]);

  const q = globalSearch.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      computed.filter(
        (r) =>
          !q ||
          [r.swCode, r.wasteDescription, r.consignmentNote, r.contractor, r.movementType]
            .join(' ')
            .toLowerCase()
            .includes(q),
      ),
    [computed, q],
  );

  const handleExport = () => {
    if (tab === 'ref') {
      exportToCsv(
        'SW_Ref_Data_First_Schedule.csv',
        ['SW Code', 'Description', 'Typical O&G Source', 'Hazard Class'],
        swRefData.map((r) => [r.swCode, r.description, r.typicalSource, r.hazardClass]),
      );
    } else {
      exportToCsv(
        'Scheduled_Waste_Register.csv',
        [
          'Entry No',
          'Date',
          'Month',
          'SW Code',
          'Waste Description',
          'Movement Type',
          'Qty (MT)',
          'Balance Effect (MT)',
          'Days in Storage',
          'e-SWIS Consignment Note',
          'Contractor',
        ],
        filtered.map((r) => [
          r.entryNo,
          r.date,
          r.month,
          r.swCode,
          r.wasteDescription,
          r.movementType,
          r.quantityMt,
          r.balanceEffect,
          r.daysInStorage,
          r.consignmentNote,
          r.contractor,
        ]),
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Scheduled Waste Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            EQ (Scheduled Wastes) Regulations 2005 · DOE e-SWIS mass balance & 3R diversion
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
                onClick={() => {
                  const nextNo =
                    swMovements.reduce((m, r) => Math.max(m, Number(r.entryNo) || 0), 0) + 1;
                  setSwEditId(undefined);
                  setSwForm({ ...EMPTY_SW, entryNo: nextNo });
                  setSwDrawer(true);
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

      {/* Sheet tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 pb-2">
        {(
          [
            { id: 'summary', label: 'SW Summary' },
            { id: 'register', label: 'SW Register' },
            { id: 'trend', label: 'SW Trend (12-Mo)' },
            { id: 'ref', label: 'Ref Data (SW Codes)' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium ${
              tab === t.id
                ? 'bg-[#0B192C] text-white'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'summary' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs">
            <div className="flex items-center gap-3">
              <label className="font-medium text-slate-700">Reporting Month:</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded border border-slate-300 px-2.5 py-1 font-data"
              >
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-slate-600">
                3R Target:{' '}
                <strong className="font-data text-slate-900">
                  {settings.swDiversionTargetPct}%
                </strong>
              </span>
              <span className="text-slate-600">
                Storage Alert:{' '}
                <strong className="font-data text-slate-900">
                  {settings.swStorageAlertDays}d
                </strong>
              </span>
              {isAdmin && (
                <div className="flex items-center gap-1.5 border-l border-slate-200 pl-3">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={swTargetDraft}
                    onChange={(e) => setSwTargetDraft(Number(e.target.value) || 0)}
                    className="w-16 rounded border border-slate-300 px-2 py-1 font-data"
                    title="3R Diversion Target %"
                  />
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={swAlertDraft}
                    onChange={(e) => setSwAlertDraft(Number(e.target.value) || 90)}
                    className="w-16 rounded border border-slate-300 px-2 py-1 font-data"
                    title="Storage Alert Days"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        swDiversionTargetPct: swTargetDraft,
                        swStorageAlertDays: swAlertDraft,
                      })
                    }
                    className="rounded bg-[#0B192C] px-2.5 py-1 font-medium text-white hover:bg-[#132742]"
                  >
                    Save
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Opening Balance</div>
              <div className="mt-1 font-data text-2xl font-semibold text-slate-900">
                {summary.openingBalance} <span className="text-xs font-normal">MT</span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Generated</div>
              <div className="mt-1 font-data text-2xl font-semibold text-[#0B192C]">
                {summary.generated} <span className="text-xs font-normal">MT</span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total 3R Diverted</div>
              <div className="mt-1 font-data text-2xl font-semibold text-emerald-600">
                {summary.total3R} <span className="text-xs font-normal">MT</span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">3R Diversion Rate</div>
              <div className="mt-1 font-data text-2xl font-semibold text-slate-900">
                {summary.diversionRate}%
              </div>
              <div
                className={`mt-0.5 text-[11px] font-semibold ${
                  summary.onTarget ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {summary.onTarget ? 'On target' : 'Below target'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Closing Balance</div>
              <div className="mt-1 font-data text-2xl font-semibold text-[#0284C7]">
                {summary.closingBalance} <span className="text-xs font-normal">MT</span>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Monthly Scheduled Waste Mass Balance ({selectedMonth})
            </h3>
            <table className="w-full max-w-2xl text-sm">
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 text-slate-600">Opening Store Balance</td>
                  <td className="py-2 text-right font-data font-medium">{summary.openingBalance} MT</td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-600">+ Generated</td>
                  <td className="py-2 text-right font-data font-medium">{summary.generated} MT</td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-600">Reduced (Avoided · 0 Balance Effect)</td>
                  <td className="py-2 text-right font-data text-slate-500">{summary.reduced} MT</td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-600">− Reused</td>
                  <td className="py-2 text-right font-data text-emerald-700">{summary.reused} MT</td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-600">− Recycled / Recovered</td>
                  <td className="py-2 text-right font-data text-emerald-700">{summary.recycled} MT</td>
                </tr>
                <tr>
                  <td className="py-2 text-slate-600">− Disposed</td>
                  <td className="py-2 text-right font-data text-amber-700">{summary.disposed} MT</td>
                </tr>
                <tr className="border-t-2 border-slate-200 font-semibold">
                  <td className="py-2.5 text-slate-900">Closing Store Balance</td>
                  <td className="py-2.5 text-right font-data text-[#0284C7]">{summary.closingBalance} MT</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'register' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="hsse-scroll overflow-x-auto">
            <table className="w-full min-w-[1150px] border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-3 py-2.5">Entry</th>
                  <th className="px-3 py-2.5">Date / Month</th>
                  <th className="px-3 py-2.5">SW Code</th>
                  <th className="px-3 py-2.5">Waste Description (Auto)</th>
                  <th className="px-3 py-2.5">Movement Type</th>
                  <th className="px-3 py-2.5 text-right">Qty (MT)</th>
                  <th className="px-3 py-2.5 text-right">Balance Effect</th>
                  <th className="px-3 py-2.5 text-right">Days Stored</th>
                  <th className="px-3 py-2.5">e-SWIS CN</th>
                  {canEdit && <th className="px-3 py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 10 : 9} className="px-6 py-12 text-center text-slate-500">
                      No scheduled waste movements logged yet.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r.id || r.entryNo} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2.5 font-data text-slate-600">{r.entryNo}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data">
                        <div className="text-slate-900">{r.date}</div>
                        <div className="text-[11px] text-slate-500">{r.month}</div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data font-semibold text-[#0284C7]">
                        {r.swCode}
                      </td>
                      <td className="max-w-[260px] truncate px-3 py-2.5 text-slate-700">
                        {r.wasteDescription}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-900">
                        {r.movementType}
                      </td>
                      <td className="px-3 py-2.5 text-right font-data">{r.quantityMt}</td>
                      <td
                        className={`px-3 py-2.5 text-right font-data font-semibold ${
                          r.balanceEffect > 0
                            ? 'text-slate-900'
                            : r.balanceEffect < 0
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {r.balanceEffect > 0 ? `+${r.balanceEffect}` : r.balanceEffect}
                      </td>
                      <td className="px-3 py-2.5 text-right font-data">
                        {r.movementType === 'Generation' ? (
                          <span className={r.storageAlert ? 'font-semibold text-red-700' : ''}>
                            {r.daysInStorage}d{r.storageAlert ? ' !' : ''}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-data text-slate-600">
                        {r.consignmentNote || '—'}
                      </td>
                      {canEdit && (
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSwEditId(r.id);
                              setSwForm({
                                entryNo: r.entryNo,
                                date: r.date,
                                swCode: r.swCode,
                                movementType: r.movementType,
                                quantityMt: r.quantityMt,
                                location: r.location,
                                contractor: r.contractor,
                                consignmentNote: r.consignmentNote,
                                remarks: r.remarks,
                              });
                              setSwDrawer(true);
                            }}
                            className="mr-1 rounded p-1 text-slate-500 hover:bg-slate-200/70"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          {canDelete && r.id && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'sw',
                                  id: r.id!,
                                  label: `Entry #${r.entryNo} (${r.swCode})`,
                                })
                              }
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

      {tab === 'trend' && (
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                12-Month Scheduled Waste Trend ({selectedYear})
              </h3>
              <p className="text-xs text-slate-500">
                Generated vs. 3R Diverted vs. Disposed with running Closing Balance (MT)
              </p>
            </div>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="rounded-md border border-slate-300 px-3 py-1.5 font-data text-xs"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="generated" name="Generated (MT)" fill="#0B192C" radius={[3, 3, 0, 0]} />
                <Bar dataKey="diverted3R" name="3R Diverted (MT)" fill="#10B981" radius={[3, 3, 0, 0]} />
                <Bar dataKey="disposed" name="Disposed (MT)" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="closingBalance"
                  name="Closing Balance (MT)"
                  stroke="#0284C7"
                  strokeWidth={2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {tab === 'ref' && (
        <div className="rounded-lg border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-700">
              EQ (Scheduled Wastes) Regulations 2005 — First Schedule Reference Lookup
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setRefEditId(undefined);
                  setRefForm(EMPTY_REF);
                  setRefDrawer(true);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-[#0284C7] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0369A1]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add SW Code
              </button>
            )}
          </div>
          <div className="hsse-scroll overflow-x-auto">
            <table className="w-full min-w-[750px] border-collapse text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="px-4 py-2.5">SW Code</th>
                  <th className="px-4 py-2.5">Abridged Description</th>
                  <th className="px-4 py-2.5">Typical O&G Sources</th>
                  <th className="px-4 py-2.5">Hazard Class</th>
                  {canEdit && <th className="px-4 py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {swRefData.map((r) => (
                  <tr key={r.id || r.swCode} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-2.5 font-data font-semibold text-[#0284C7]">
                      {r.swCode}
                    </td>
                    <td className="px-4 py-2.5 text-slate-900">{r.description}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.typicalSource}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.hazardClass}</td>
                    {canEdit && (
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setRefEditId(r.id);
                            setRefForm({ ...r });
                            setRefDrawer(true);
                          }}
                          className="mr-1 rounded p-1 text-slate-500 hover:bg-slate-200/70"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        {canDelete && r.id && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({ kind: 'ref', id: r.id!, label: r.swCode })
                            }
                            className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700"
                            title="Move to Trash (Admin only)"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Manual SW Movement Drawer */}
      <SlideDrawer
        open={swDrawer}
        onClose={() => setSwDrawer(false)}
        title={swEditId ? 'Edit Scheduled Waste Movement' : 'Log Scheduled Waste Movement'}
        subtitle="Auto-maps waste description & mass balance effect"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveSw(
              {
                ...swForm,
                entryNo: Number(swForm.entryNo) || 1,
                quantityMt: Number(swForm.quantityMt) || 0,
                updatedAt: new Date().toISOString(),
              },
              swEditId,
            );
            setSwDrawer(false);
          }}
          className="space-y-4 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Entry No.</label>
              <input
                type="number"
                required
                value={swForm.entryNo}
                onChange={(e) => setSwForm({ ...swForm, entryNo: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Date</label>
              <input
                type="date"
                required
                value={swForm.date}
                onChange={(e) => setSwForm({ ...swForm, date: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">SW Code</label>
              <select
                value={swForm.swCode}
                onChange={(e) => setSwForm({ ...swForm, swCode: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              >
                {swRefData.map((r) => (
                  <option key={r.swCode} value={r.swCode}>
                    {r.swCode} — {r.description.slice(0, 36)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Movement Type</label>
              <select
                value={swForm.movementType}
                onChange={(e) =>
                  setSwForm({ ...swForm, movementType: e.target.value as SwMovementType })
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              >
                <option value="Generation">Generation (+Qty)</option>
                <option value="Reduce (Avoided)">Reduce (Avoided · 0)</option>
                <option value="Reuse">Reuse (−Qty)</option>
                <option value="Recycle / Recovery">Recycle / Recovery (−Qty)</option>
                <option value="Disposal">Disposal (−Qty)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Quantity (MT)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                required
                value={swForm.quantityMt}
                onChange={(e) =>
                  setSwForm({ ...swForm, quantityMt: Number(e.target.value) || 0 })
                }
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">e-SWIS Consignment Note</label>
              <input
                value={swForm.consignmentNote}
                onChange={(e) => setSwForm({ ...swForm, consignmentNote: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-700">Location</label>
              <input
                value={swForm.location}
                onChange={(e) => setSwForm({ ...swForm, location: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Contractor</label>
              <input
                value={swForm.contractor}
                onChange={(e) => setSwForm({ ...swForm, contractor: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Remarks</label>
            <textarea
              rows={2}
              value={swForm.remarks}
              onChange={(e) => setSwForm({ ...swForm, remarks: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setSwDrawer(false)}
              className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0284C7] px-4 py-2 font-medium text-white hover:bg-[#0369A1]"
            >
              Save Movement
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* Ref Data Drawer */}
      <SlideDrawer
        open={refDrawer}
        onClose={() => setRefDrawer(false)}
        title={refEditId ? 'Edit SW Code Reference' : 'Add SW Code Reference'}
        subtitle="First Schedule · EQ (Scheduled Wastes) Regulations 2005"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onSaveRef(refForm, refEditId);
            setRefDrawer(false);
          }}
          className="space-y-4 text-xs"
        >
          <div>
            <label className="mb-1 block font-medium text-slate-700">SW Code</label>
            <input
              required
              value={refForm.swCode}
              onChange={(e) => setRefForm({ ...refForm, swCode: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 font-data"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Description</label>
            <textarea
              required
              rows={3}
              value={refForm.description}
              onChange={(e) => setRefForm({ ...refForm, description: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Typical O&G Sources</label>
            <input
              value={refForm.typicalSource}
              onChange={(e) => setRefForm({ ...refForm, typicalSource: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-700">Hazard Class</label>
            <input
              value={refForm.hazardClass}
              onChange={(e) => setRefForm({ ...refForm, hazardClass: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setRefDrawer(false)}
              className="rounded-md border border-slate-300 px-4 py-2 font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#0284C7] px-4 py-2 font-medium text-white hover:bg-[#0369A1]"
            >
              Save Reference Code
            </button>
          </div>
        </form>
      </SlideDrawer>

      <ExcelUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Bulk Upload Scheduled Waste Register (.xlsx)"
        subtitle="MOC and Scheduled Waste Tracker.xlsx · SW Register"
        templateFilename="SW_Register_Template.xlsx"
        templateSheetName="SW Register"
        templateHeaders={SW_TEMPLATE_HEADERS}
        templateSampleRow={[
          1,
          '2026-12-15',
          'SW 305',
          'Generation',
          2.5,
          'SEPAT SW Store',
          'Operations',
          '',
          'Sample movement',
        ]}
        preferredSheetHints={['SW Register', 'Scheduled Waste']}
        previewColumns={[
          { key: 'entryNo', label: 'Entry' },
          { key: 'date', label: 'Date' },
          { key: 'swCode', label: 'SW Code' },
          { key: 'movementType', label: 'Movement Type' },
          { key: 'quantityMt', label: 'Qty (MT)' },
          { key: 'consignmentNote', label: 'e-SWIS CN' },
        ]}
        parseSheet={(rows) => parseSwRows(rows)}
        onImport={onBulkImport}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Move Item to Trash"
        description={`Move ${deleteTarget?.label} to Admin Trash?`}
        confirmLabel="Move to Trash"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === 'sw') await onDeleteSw(deleteTarget.id);
          else await onDeleteRef(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
