import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CalendarRange,
  CheckCircle2,
  Download,
  Leaf,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DEFAULT_GHG_PARAMETERS } from '../../lib/constants';
import { exportToCsv } from '../../lib/exportCsv';
import { GHG_TEMPLATE_HEADERS, parseGhgRows } from '../../lib/excelParsers';
import {
  MONTH_LABELS,
  computeDailyTotals,
  computeGhgSummary,
  formatNum,
} from '../../lib/ghgCalculations';
import type {
  GhgDailyLogRecord,
  GhgDenominatorsRecord,
  GhgParametersRecord,
  GwpSet,
} from '../../lib/types';
import { ConfirmDialog } from '../ConfirmDialog';
import { ExcelUploadModal } from '../ExcelUploadModal';
import { SlideDrawer } from '../SlideDrawer';

type GhgTabId = 'summary' | 'daily' | 'monthly' | 'calc' | 'parameters' | 'basis';

interface GhgModuleProps {
  logs: GhgDailyLogRecord[];
  params: GhgParametersRecord;
  denominators: GhgDenominatorsRecord;
  canEdit: boolean;
  canDelete: boolean;
  globalSearch: string;
  onSaveLog: (rec: GhgDailyLogRecord, id?: string) => Promise<void>;
  onBulkImportLogs: (rows: GhgDailyLogRecord[]) => Promise<void>;
  onDeleteLog: (id: string) => Promise<void>;
  onSaveParameters: (next: GhgParametersRecord) => Promise<void>;
  onSaveDenominators: (next: GhgDenominatorsRecord) => Promise<void>;
}

const EMPTY_LOG = (): GhgDailyLogRecord => ({
  date: new Date().toISOString().slice(0, 10),
  fuelGasSm3: 0,
  dieselL: 0,
  gasFlaredSm3: 0,
  gasVentedSm3: 0,
  fugitiveCh4Kg: 0,
  r134aKg: 0,
  r410aKg: 0,
  r32Kg: 0,
  electricityKwh: 0,
  notes: '',
});

const TABS: Array<{ id: GhgTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'summary', label: 'Summary & KPIs', icon: Leaf },
  { id: 'daily', label: 'Daily Log', icon: CalendarRange },
  { id: 'monthly', label: 'Monthly Roll-up', icon: CheckCircle2 },
  { id: 'calc', label: 'Emissions Calc', icon: Calculator },
  { id: 'parameters', label: 'Parameters', icon: Sliders },
  { id: 'basis', label: 'Basis & Sources', icon: BookOpen },
];

export const GhgModule: React.FC<GhgModuleProps> = ({
  logs,
  params,
  denominators,
  canEdit,
  canDelete,
  globalSearch,
  onSaveLog,
  onBulkImportLogs,
  onDeleteLog,
  onSaveParameters,
  onSaveDenominators,
}) => {
  const [activeTab, setActiveTab] = useState<GhgTabId>('summary');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [formState, setFormState] = useState<GhgDailyLogRecord>(EMPTY_LOG);
  const [savingLog, setSavingLog] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; date: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Denominator editing state
  const [denomDraft, setDenomDraft] = useState<{ throughputBbl: string; manhoursWorked: string }>({
    throughputBbl: String(denominators.throughputBbl || ''),
    manhoursWorked: String(denominators.manhoursWorked || ''),
  });
  const [denomDirty, setDenomDirty] = useState(false);
  const [savingDenom, setSavingDenom] = useState(false);

  // Parameters editing state
  const [paramDraft, setParamDraft] = useState<GhgParametersRecord>(params);
  const [gridFactorText, setGridFactorText] = useState<string>(
    params.gridFactorKgPerKwh === null || params.gridFactorKgPerKwh === undefined
      ? ''
      : String(params.gridFactorKgPerKwh),
  );
  const [paramDirty, setParamDirty] = useState(false);
  const [savingParams, setSavingParams] = useState(false);

  // Sync incoming Firestore props when user hasn't modified local draft
  React.useEffect(() => {
    if (!paramDirty) {
      setParamDraft(params);
      setGridFactorText(
        params.gridFactorKgPerKwh === null || params.gridFactorKgPerKwh === undefined
          ? ''
          : String(params.gridFactorKgPerKwh),
      );
    }
  }, [params, paramDirty]);

  React.useEffect(() => {
    if (!denomDirty) {
      setDenomDraft({
        throughputBbl: denominators.throughputBbl ? String(denominators.throughputBbl) : '',
        manhoursWorked: denominators.manhoursWorked ? String(denominators.manhoursWorked) : '',
      });
    }
  }, [denominators, denomDirty]);

  // Live summary uses active param draft while editing on Parameters tab
  const effectiveParams: GhgParametersRecord = useMemo(() => {
    if (!paramDirty) return params;
    const trimmed = gridFactorText.trim();
    const parsedGrid = trimmed === '' ? null : Number(trimmed);
    return {
      ...paramDraft,
      gridFactorKgPerKwh:
        parsedGrid !== null && !Number.isNaN(parsedGrid) ? Math.max(0, parsedGrid) : null,
    };
  }, [paramDirty, params, paramDraft, gridFactorText]);

  const summary = useMemo(
    () => computeGhgSummary(logs, effectiveParams, denominators),
    [logs, effectiveParams, denominators],
  );

  const dailyComputed = useMemo(
    () => computeDailyTotals(logs, effectiveParams),
    [logs, effectiveParams],
  );

  const filteredDaily = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return dailyComputed.filter((row) => {
      if (monthFilter !== 'all' && String(row.month) !== monthFilter) return false;
      if (!q) return true;
      return (
        row.date.toLowerCase().includes(q) ||
        row.dayName.toLowerCase().includes(q) ||
        (row.notes || '').toLowerCase().includes(q)
      );
    });
  }, [dailyComputed, monthFilter, globalSearch]);

  const openAddDrawer = () => {
    setEditingId(undefined);
    setFormState({
      ...EMPTY_LOG(),
      date: `${effectiveParams.reportingYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`,
    });
    setDrawerOpen(true);
  };

  const openEditDrawer = (row: GhgDailyLogRecord) => {
    setEditingId(row.id);
    setFormState({
      date: row.date,
      fuelGasSm3: row.fuelGasSm3 || 0,
      dieselL: row.dieselL || 0,
      gasFlaredSm3: row.gasFlaredSm3 || 0,
      gasVentedSm3: row.gasVentedSm3 || 0,
      fugitiveCh4Kg: row.fugitiveCh4Kg || 0,
      r134aKg: row.r134aKg || 0,
      r410aKg: row.r410aKg || 0,
      r32Kg: row.r32Kg || 0,
      electricityKwh: row.electricityKwh || 0,
      notes: row.notes || '',
    });
    setDrawerOpen(true);
  };

  const handleSubmitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.date) return;
    setSavingLog(true);
    try {
      await onSaveLog(
        {
          ...formState,
          updatedAt: new Date().toISOString(),
        },
        editingId,
      );
      setDrawerOpen(false);
    } finally {
      setSavingLog(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteLog(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveDenomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDenom(true);
    try {
      await onSaveDenominators({
        reportingYear: effectiveParams.reportingYear,
        throughputBbl: Math.max(0, Number(denomDraft.throughputBbl) || 0),
        manhoursWorked: Math.max(0, Number(denomDraft.manhoursWorked) || 0),
        updatedAt: new Date().toISOString(),
      });
      setDenomDirty(false);
    } finally {
      setSavingDenom(false);
    }
  };

  const handleSaveParamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingParams(true);
    try {
      const trimmed = gridFactorText.trim();
      const parsedGrid = trimmed === '' ? null : Number(trimmed);
      await onSaveParameters({
        ...paramDraft,
        gridFactorKgPerKwh:
          parsedGrid !== null && !Number.isNaN(parsedGrid) ? Math.max(0, parsedGrid) : null,
        updatedAt: new Date().toISOString(),
      });
      setParamDirty(false);
    } finally {
      setSavingParams(false);
    }
  };

  const handleGwpToggle = (nextSet: GwpSet) => {
    setParamDraft((prev) => ({ ...prev, gwpSet: nextSet }));
    setParamDirty(true);
  };

  const handleExportDailyCsv = () => {
    exportToCsv(
      `sepat-fpso-ghg-daily-log-${effectiveParams.reportingYear}`,
      [
        'Date',
        'Day',
        'Month',
        'Fuel Gas (Sm3)',
        'Diesel (L)',
        'Gas Flared (Sm3)',
        'Gas Vented (Sm3)',
        'Fugitive CH4 (kg)',
        'R-134a (kg)',
        'R-410A (kg)',
        'R-32 (kg)',
        'Purchased Electricity (kWh)',
        'Daily Total (tCO2e)',
        'Cumulative YTD (tCO2e)',
        'Notes',
      ],
      filteredDaily.map((r) => [
        r.date,
        r.dayName,
        r.month,
        r.fuelGasSm3,
        r.dieselL,
        r.gasFlaredSm3,
        r.gasVentedSm3,
        r.fugitiveCh4Kg,
        r.r134aKg,
        r.r410aKg,
        r.r32Kg,
        r.electricityKwh,
        r.dailyTco2e.toFixed(4),
        r.cumulativeYtdTco2e.toFixed(4),
        r.notes || '',
      ]),
    );
  };

  const handleExportEmissionsCsv = () => {
    exportToCsv(
      `sepat-fpso-ghg-emissions-calc-${effectiveParams.reportingYear}`,
      [
        'Month',
        'Fuel Gas (tCO2e)',
        'Diesel (tCO2e)',
        'Flaring (tCO2e)',
        'Venting (tCO2e)',
        'Fugitive CH4 (tCO2e)',
        'Refrigerants (tCO2e)',
        'Electricity (tCO2e)',
        'Scope 1 (tCO2e)',
        'Scope 2 (tCO2e)',
        'Total (tCO2e)',
      ],
      [...summary.calc.monthlyRows, summary.calc.annualTotals].map((m) => [
        m.monthLabel,
        m.fuelGas.toFixed(3),
        m.diesel.toFixed(3),
        m.flaring.toFixed(3),
        m.venting.toFixed(3),
        m.fugitive.toFixed(3),
        m.refrigerants.toFixed(3),
        m.electricity.toFixed(3),
        m.scope1.toFixed(3),
        m.scope2.toFixed(3),
        m.total.toFixed(3),
      ]),
    );
  };

  const activeShareChart = summary.sourceShares.filter((s) => s.value > 0);
  const updateNumParam = (field: keyof GhgParametersRecord, raw: string) => {
    const val = Number(raw);
    setParamDraft((prev) => ({
      ...prev,
      [field]: Number.isNaN(val) ? 0 : val,
    }));
    setParamDirty(true);
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              GHG Emissions Tracking & Calculation
            </h1>
            <span className="rounded bg-[#0B192C] px-2 py-0.5 font-data text-[11px] font-medium text-white">
              FY {summary.reportingYear} · {effectiveParams.gwpSet}
            </span>
            {summary.gridFactorUnset && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                <AlertTriangle className="h-3 w-3" />
                Grid factor not set
              </span>
            )}
            {!summary.compositionValid && (
              <span className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                <AlertTriangle className="h-3 w-3" />
                Gas composition sum {summary.compositionSum.toFixed(3)} ≠ 1.000
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            SEPAT FPSO · API Compendium 2021 (Tier 1) dynamic Scope 1 & Scope 2 inventory
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={openAddDrawer}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0369A1]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Daily Entry
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-[#0284C7] text-[#0284C7]'
                  : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SUMMARY & KPIs */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          {/* Primary KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Scope 1 (Direct Emissions)</div>
              <div className="mt-2 font-data text-2xl font-semibold text-slate-900">
                {formatNum(summary.scope1Tco2e, 2)}{' '}
                <span className="text-sm font-normal text-slate-400">tCO₂e</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Fuel gas, diesel, flaring, venting, fugitive & refrigerants
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span>Scope 2 (Electricity)</span>
                {summary.gridFactorUnset && (
                  <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                    Grid factor not set
                  </span>
                )}
              </div>
              <div className="mt-2 font-data text-2xl font-semibold text-slate-900">
                {formatNum(summary.scope2Tco2e, 2)}{' '}
                <span className="text-sm font-normal text-slate-400">tCO₂e</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {formatNum(summary.rollup.annual.electricityKwh, 0)} kWh purchased ·{' '}
                {summary.gridFactorUnset
                  ? 'Set EF in Parameters'
                  : `${effectiveParams.gridFactorKgPerKwh} kg CO₂e/kWh`}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#0B192C] p-5 text-white">
              <div className="text-xs font-medium text-slate-300">Total Scope 1 + 2</div>
              <div className="mt-2 font-data text-2xl font-semibold">
                {formatNum(summary.totalTco2e, 2)}{' '}
                <span className="text-sm font-normal text-slate-300">tCO₂e</span>
              </div>
              <div className="mt-1 text-xs text-slate-300">
                FY {summary.reportingYear} · GWP {effectiveParams.gwpSet} (CH₄=
                {summary.derived.gwp.ch4}, N₂O={summary.derived.gwp.n2o})
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Reporting Completeness</div>
              <div className="mt-2 font-data text-2xl font-semibold text-slate-900">
                {summary.activeDays}{' '}
                <span className="text-sm font-normal text-slate-400">/ {summary.daysInYear} d</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${Math.min(100, summary.completenessPct)}%` }}
                />
              </div>
              <div className="mt-1 font-data text-[11px] text-slate-500">
                {formatNum(summary.completenessPct, 1)}% days with recorded emissions
              </div>
            </div>
          </div>

          {/* Intensity KPIs */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Intensity — kg CO₂e / boe</div>
              <div className="mt-1.5 font-data text-xl font-semibold text-slate-900">
                {summary.kgCo2ePerBoe !== null ? formatNum(summary.kgCo2ePerBoe, 2) : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {denominators.throughputBbl > 0
                  ? `Basis: ${denominators.throughputBbl.toLocaleString()} bbl throughput`
                  : 'Enter throughput (bbl) in Monthly Roll-up'}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Intensity — tCO₂e / 1,000 bbl</div>
              <div className="mt-1.5 font-data text-xl font-semibold text-slate-900">
                {summary.tCo2ePer1000Bbl !== null ? formatNum(summary.tCo2ePer1000Bbl, 3) : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Total tCO₂e ÷ (Throughput bbl ÷ 1,000)
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Intensity — kg CO₂e / manhour</div>
              <div className="mt-1.5 font-data text-xl font-semibold text-slate-900">
                {summary.kgCo2ePerManhour !== null ? formatNum(summary.kgCo2ePerManhour, 3) : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {denominators.manhoursWorked > 0
                  ? `Basis: ${denominators.manhoursWorked.toLocaleString()} hrs worked`
                  : 'Enter manhours worked in Monthly Roll-up'}
              </div>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-7">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Monthly Emissions Trend (tCO₂e)
                </h2>
                <p className="text-xs text-slate-500">
                  Jan–Dec {summary.reportingYear} · Stacked Scope 1 (Direct) & Scope 2 (Electricity)
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={summary.monthlyTrend}
                    margin={{ top: 8, right: 12, left: -8, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val: unknown, name: unknown) => [
                        `${formatNum(Number(val) || 0, 2)} tCO₂e`,
                        String(name),
                      ]}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="scope1"
                      name="Scope 1 (Direct)"
                      stackId="a"
                      fill="#0284C7"
                      radius={[0, 0, 0, 0]}
                    />
                    <Bar
                      dataKey="scope2"
                      name="Scope 2 (Electricity)"
                      stackId="a"
                      fill="#10B981"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-5">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-slate-900">Emissions Share by Source</h2>
                <p className="text-xs text-slate-500">
                  Percentage contribution to total annual tCO₂e
                </p>
              </div>
              {activeShareChart.length === 0 ? (
                <div className="flex h-72 flex-col items-center justify-center text-center text-xs text-slate-500">
                  <Leaf className="mb-2 h-8 w-8 text-slate-300" />
                  No emission activity recorded for {summary.reportingYear}.
                </div>
              ) : (
                <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={activeShareChart}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={48}
                          outerRadius={78}
                          paddingAngle={2}
                        >
                          {activeShareChart.map((entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: unknown) => [
                            `${formatNum(Number(val) || 0, 2)} tCO₂e`,
                            'Emissions',
                          ]}
                          contentStyle={{
                            borderRadius: '8px',
                            border: '1px solid #E2E8F0',
                            fontSize: '12px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-2 text-xs">
                    {summary.sourceShares.map((s) => (
                      <li key={s.name} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 truncate text-slate-700">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-sm"
                            style={{ backgroundColor: s.color }}
                          />
                          <span className="truncate">{s.name}</span>
                        </span>
                        <span className="font-data whitespace-nowrap text-slate-900">
                          {formatNum(s.sharePct, 1)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Annual Split by Gas Summary Table */}
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Annual Split by Gas (FY {summary.reportingYear})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-2.5">Source</th>
                    <th className="px-3 py-2.5">Scope</th>
                    <th className="px-3 py-2.5 text-right">CO₂ (t)</th>
                    <th className="px-3 py-2.5 text-right">CH₄ (t)</th>
                    <th className="px-3 py-2.5 text-right">N₂O (t)</th>
                    <th className="px-3 py-2.5 text-right">CO₂e (t)</th>
                    <th className="px-4 py-2.5 text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-data">
                  {summary.gasSplit.map((r) => (
                    <tr key={r.source} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2 font-sans font-medium text-slate-900">{r.source}</td>
                      <td className="px-3 py-2 font-sans">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                            r.scope === 1
                              ? 'bg-sky-50 text-sky-700 border border-sky-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          Scope {r.scope}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right text-slate-700">{formatNum(r.co2T, 3)}</td>
                      <td className="px-3 py-2 text-right text-slate-700">{formatNum(r.ch4T, 4)}</td>
                      <td className="px-3 py-2 text-right text-slate-700">{formatNum(r.n2oT, 5)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {formatNum(r.co2eT, 2)}
                      </td>
                      <td className="px-4 py-2 text-right text-slate-600">
                        {formatNum(r.sharePct, 1)}%
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-900">
                    <td className="px-4 py-2.5 font-sans">Total</td>
                    <td className="px-3 py-2.5 font-sans">1 + 2</td>
                    <td className="px-3 py-2.5 text-right">
                      {formatNum(summary.gasSplitTotals.co2T, 3)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatNum(summary.gasSplitTotals.ch4T, 4)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatNum(summary.gasSplitTotals.n2oT, 5)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatNum(summary.gasSplitTotals.co2eT, 2)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {summary.totalTco2e > 0 ? '100.0%' : '0.0%'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DAILY LOG */}
      {activeTab === 'daily' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2 font-medium text-slate-700">
                Month:
                <select
                  value={monthFilter}
                  onChange={(e) => setMonthFilter(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="all">All Months</option>
                  {MONTH_LABELS.map((m, idx) => (
                    <option key={m} value={String(idx + 1)}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              <span className="font-data text-slate-500">
                {filteredDaily.length} record{filteredDaily.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportDailyCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setUploadOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Excel
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={openAddDrawer}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0369A1]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Daily Entry
                </button>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="hsse-scroll overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="whitespace-nowrap px-3 py-2.5">Date</th>
                    <th className="whitespace-nowrap px-2 py-2.5">Day</th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-center">Mo</th>
                    <th className="whitespace-nowrap px-2.5 py-2.5 text-right">Fuel Gas (Sm³)</th>
                    <th className="whitespace-nowrap px-2.5 py-2.5 text-right">Diesel (L)</th>
                    <th className="whitespace-nowrap px-2.5 py-2.5 text-right">Flared (Sm³)</th>
                    <th className="whitespace-nowrap px-2.5 py-2.5 text-right">Vented (Sm³)</th>
                    <th className="whitespace-nowrap px-2.5 py-2.5 text-right">Fug. CH₄ (kg)</th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-right">R-134a (kg)</th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-right">R-410A (kg)</th>
                    <th className="whitespace-nowrap px-2 py-2.5 text-right">R-32 (kg)</th>
                    <th className="whitespace-nowrap px-2.5 py-2.5 text-right">Elec (kWh)</th>
                    <th className="whitespace-nowrap bg-sky-50/70 px-3 py-2.5 text-right text-[#0B192C]">
                      Daily Total (tCO₂e)
                    </th>
                    <th className="whitespace-nowrap bg-slate-100/80 px-3 py-2.5 text-right text-[#0B192C]">
                      Cum. YTD (tCO₂e)
                    </th>
                    {(canEdit || canDelete) && (
                      <th className="whitespace-nowrap px-3 py-2.5 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-data">
                  {filteredDaily.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEdit || canDelete ? 15 : 14}
                        className="px-4 py-10 text-center font-sans text-slate-500"
                      >
                        No daily GHG entries found. Click &ldquo;Add Daily Entry&rdquo; or upload an
                        Excel workbook to get started.
                      </td>
                    </tr>
                  ) : (
                    filteredDaily.map((row) => (
                      <tr key={row.id || row.date} className="hover:bg-slate-50/80">
                        <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">
                          {row.date}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 font-sans text-slate-500">
                          {row.dayName}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-center text-slate-500">
                          {row.month || '—'}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right">
                          {formatNum(row.fuelGasSm3, 0)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right">
                          {formatNum(row.dieselL, 0)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right">
                          {formatNum(row.gasFlaredSm3, 0)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right">
                          {formatNum(row.gasVentedSm3, 0)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right">
                          {formatNum(row.fugitiveCh4Kg, 1)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">
                          {formatNum(row.r134aKg, 1)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">
                          {formatNum(row.r410aKg, 1)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">
                          {formatNum(row.r32Kg, 1)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2 text-right">
                          {formatNum(row.electricityKwh, 0)}
                        </td>
                        <td className="whitespace-nowrap bg-sky-50/40 px-3 py-2 text-right font-semibold text-[#0284C7]">
                          {formatNum(row.dailyTco2e, 3)}
                        </td>
                        <td className="whitespace-nowrap bg-slate-50/80 px-3 py-2 text-right font-semibold text-slate-900">
                          {formatNum(row.cumulativeYtdTco2e, 2)}
                        </td>
                        {(canEdit || canDelete) && (
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditDrawer(row)}
                                  className="rounded p-1 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                                  title="Edit entry"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {canDelete && row.id && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteTarget({ id: row.id as string, date: row.date })
                                  }
                                  className="rounded p-1 text-red-500 hover:bg-red-50 hover:text-red-700"
                                  title="Delete entry (move to Trash)"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MONTHLY ROLL-UP */}
      {activeTab === 'monthly' && (
        <div className="space-y-6">
          {/* Annual Denominator Inputs */}
          <form
            onSubmit={(e) => void handleSaveDenomSubmit(e)}
            className="rounded-lg border border-slate-200 bg-white p-5"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Annual Intensity Denominators (FY {summary.reportingYear})
                </h2>
                <p className="text-xs text-slate-500">
                  Used dynamically to compute kg CO₂e / boe, tCO₂e / 1,000 bbl, and kg CO₂e / manhour
                </p>
              </div>
              {canEdit && (
                <button
                  type="submit"
                  disabled={savingDenom || !denomDirty}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0369A1] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingDenom ? 'Saving...' : 'Save Denominators'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="block text-xs">
                <span className="font-medium text-slate-700">
                  D1 · Crude Oil / Production Throughput (bbl)
                </span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  disabled={!canEdit}
                  value={denomDraft.throughputBbl}
                  onChange={(e) => {
                    setDenomDraft((p) => ({ ...p, throughputBbl: e.target.value }));
                    setDenomDirty(true);
                  }}
                  placeholder="e.g. 485000"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm disabled:bg-slate-50 disabled:text-slate-500"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-slate-700">D2 · Manhours Worked (hrs)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  disabled={!canEdit}
                  value={denomDraft.manhoursWorked}
                  onChange={(e) => {
                    setDenomDraft((p) => ({ ...p, manhoursWorked: e.target.value }));
                    setDenomDirty(true);
                  }}
                  placeholder="e.g. 826800"
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm disabled:bg-slate-50 disabled:text-slate-500"
                />
              </label>
            </div>
          </form>

          {/* Auto-summed Monthly Activity Roll-up */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Monthly Activity Roll-up (FY {summary.reportingYear})
              </h2>
              <p className="text-xs text-slate-500">
                Automatically aggregated from Daily Log entries across all 9 activity sources
              </p>
            </div>
            <div className="hsse-scroll overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-2.5">Month</th>
                    <th className="px-2.5 py-2.5 text-center">Days</th>
                    <th className="px-2.5 py-2.5 text-right">Fuel Gas (Sm³)</th>
                    <th className="px-2.5 py-2.5 text-right">Diesel (L)</th>
                    <th className="px-2.5 py-2.5 text-right">Flared (Sm³)</th>
                    <th className="px-2.5 py-2.5 text-right">Vented (Sm³)</th>
                    <th className="px-2.5 py-2.5 text-right">Fug. CH₄ (kg)</th>
                    <th className="px-2.5 py-2.5 text-right">R-134a (kg)</th>
                    <th className="px-2.5 py-2.5 text-right">R-410A (kg)</th>
                    <th className="px-2.5 py-2.5 text-right">R-32 (kg)</th>
                    <th className="px-4 py-2.5 text-right">Electricity (kWh)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-data">
                  {summary.rollup.months.map((m) => (
                    <tr key={m.monthIndex} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2 font-sans font-medium text-slate-900">
                        {m.monthLabel}
                      </td>
                      <td className="px-2.5 py-2 text-center text-slate-500">{m.daysRecorded}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(m.fuelGasSm3, 0)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(m.dieselL, 0)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(m.gasFlaredSm3, 0)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(m.gasVentedSm3, 0)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(m.fugitiveCh4Kg, 1)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(m.r134aKg, 1)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(m.r410aKg, 1)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(m.r32Kg, 1)}</td>
                      <td className="px-4 py-2 text-right">{formatNum(m.electricityKwh, 0)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-900">
                    <td className="px-4 py-2.5 font-sans">Annual Total</td>
                    <td className="px-2.5 py-2.5 text-center">
                      {summary.rollup.annual.daysRecorded}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.rollup.annual.fuelGasSm3, 0)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.rollup.annual.dieselL, 0)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.rollup.annual.gasFlaredSm3, 0)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.rollup.annual.gasVentedSm3, 0)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.rollup.annual.fugitiveCh4Kg, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.rollup.annual.r134aKg, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.rollup.annual.r410aKg, 1)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.rollup.annual.r32Kg, 1)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {formatNum(summary.rollup.annual.electricityKwh, 0)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EMISSIONS CALC */}
      {activeTab === 'calc' && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Table A · Monthly tCO₂e by Source (FY {summary.reportingYear})
                </h2>
                <p className="text-xs text-slate-500">
                  Computed live from Monthly Roll-up × API Compendium 2021 derived factors
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportEmissionsCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            </div>
            <div className="hsse-scroll overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-2.5">Month</th>
                    <th className="px-2.5 py-2.5 text-right">Fuel Gas</th>
                    <th className="px-2.5 py-2.5 text-right">Diesel</th>
                    <th className="px-2.5 py-2.5 text-right">Flaring</th>
                    <th className="px-2.5 py-2.5 text-right">Venting</th>
                    <th className="px-2.5 py-2.5 text-right">Fug. CH₄</th>
                    <th className="px-2.5 py-2.5 text-right">Refrig.</th>
                    <th className="px-2.5 py-2.5 text-right">Elec. (S2)</th>
                    <th className="bg-sky-50/70 px-3 py-2.5 text-right text-[#0B192C]">Scope 1</th>
                    <th className="bg-emerald-50/70 px-3 py-2.5 text-right text-emerald-900">
                      Scope 2
                    </th>
                    <th className="bg-slate-100 px-4 py-2.5 text-right text-slate-900">
                      Total (tCO₂e)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-data">
                  {summary.calc.monthlyRows.map((r) => (
                    <tr key={r.monthIndex} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2 font-sans font-medium text-slate-900">
                        {r.monthLabel}
                      </td>
                      <td className="px-2.5 py-2 text-right">{formatNum(r.fuelGas, 2)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(r.diesel, 2)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(r.flaring, 2)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(r.venting, 2)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(r.fugitive, 2)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(r.refrigerants, 2)}</td>
                      <td className="px-2.5 py-2 text-right">{formatNum(r.electricity, 2)}</td>
                      <td className="bg-sky-50/40 px-3 py-2 text-right font-medium text-[#0284C7]">
                        {formatNum(r.scope1, 2)}
                      </td>
                      <td className="bg-emerald-50/40 px-3 py-2 text-right font-medium text-emerald-700">
                        {formatNum(r.scope2, 2)}
                      </td>
                      <td className="bg-slate-50 px-4 py-2 text-right font-semibold text-slate-900">
                        {formatNum(r.total, 2)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-300 bg-slate-100 font-semibold text-slate-900">
                    <td className="px-4 py-2.5 font-sans">Annual Total</td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.calc.annualTotals.fuelGas, 2)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.calc.annualTotals.diesel, 2)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.calc.annualTotals.flaring, 2)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.calc.annualTotals.venting, 2)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.calc.annualTotals.fugitive, 2)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.calc.annualTotals.refrigerants, 2)}
                    </td>
                    <td className="px-2.5 py-2.5 text-right">
                      {formatNum(summary.calc.annualTotals.electricity, 2)}
                    </td>
                    <td className="bg-sky-100/70 px-3 py-2.5 text-right text-[#0284C7]">
                      {formatNum(summary.calc.annualTotals.scope1, 2)}
                    </td>
                    <td className="bg-emerald-100/70 px-3 py-2.5 text-right text-emerald-800">
                      {formatNum(summary.calc.annualTotals.scope2, 2)}
                    </td>
                    <td className="bg-slate-200 px-4 py-2.5 text-right">
                      {formatNum(summary.calc.annualTotals.total, 2)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Table B · Annual Split by Gas (tCO₂, tCH₄, tN₂O, tCO₂e)
              </h2>
              <p className="text-xs text-slate-500">
                CO₂e = CO₂ + CH₄ × {summary.derived.gwp.ch4} + N₂O × {summary.derived.gwp.n2o} (
                {effectiveParams.gwpSet})
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-2.5">Source</th>
                    <th className="px-3 py-2.5">Scope</th>
                    <th className="px-3 py-2.5 text-right">CO₂ (t)</th>
                    <th className="px-3 py-2.5 text-right">CH₄ (t)</th>
                    <th className="px-3 py-2.5 text-right">N₂O (t)</th>
                    <th className="px-3 py-2.5 text-right">CO₂e (t)</th>
                    <th className="px-4 py-2.5 text-right">% Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-data">
                  {summary.gasSplit.map((r) => (
                    <tr key={r.source}>
                      <td className="px-4 py-2 font-sans font-medium text-slate-900">{r.source}</td>
                      <td className="px-3 py-2 font-sans text-slate-600">Scope {r.scope}</td>
                      <td className="px-3 py-2 text-right">{formatNum(r.co2T, 3)}</td>
                      <td className="px-3 py-2 text-right">{formatNum(r.ch4T, 4)}</td>
                      <td className="px-3 py-2 text-right">{formatNum(r.n2oT, 5)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">
                        {formatNum(r.co2eT, 2)}
                      </td>
                      <td className="px-4 py-2 text-right">{formatNum(r.sharePct, 1)}%</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-900">
                    <td className="px-4 py-2.5 font-sans">Total</td>
                    <td className="px-3 py-2.5 font-sans">1 + 2</td>
                    <td className="px-3 py-2.5 text-right">
                      {formatNum(summary.gasSplitTotals.co2T, 3)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatNum(summary.gasSplitTotals.ch4T, 4)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatNum(summary.gasSplitTotals.n2oT, 5)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatNum(summary.gasSplitTotals.co2eT, 2)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {summary.totalTco2e > 0 ? '100.0%' : '0.0%'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: PARAMETERS */}
      {activeTab === 'parameters' && (
        <form onSubmit={(e) => void handleSaveParamSubmit(e)} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Calculation Parameters & Emission Factors
              </h2>
              <p className="text-xs text-slate-500">
                {canEdit
                  ? 'Edits update all derived factors live. Save to persist to Firestore and log to Activity Logs.'
                  : 'Read-only view. Admin or Staff access required to edit emission parameters.'}
              </p>
            </div>
            {canEdit && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setParamDraft(DEFAULT_GHG_PARAMETERS);
                    setGridFactorText('');
                    setParamDirty(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset API 2021 Defaults
                </button>
                <button
                  type="submit"
                  disabled={savingParams || !paramDirty}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0284C7] px-4 py-2 text-xs font-medium text-white hover:bg-[#0369A1] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingParams ? 'Saving...' : 'Save Parameters'}
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* Reporting Period & GWP Set */}
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">Reporting Basis & GWP Set</h3>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Reporting Year</span>
                  <input
                    type="number"
                    min="2020"
                    max="2050"
                    disabled={!canEdit}
                    value={paramDraft.reportingYear}
                    onChange={(e) => updateNumParam('reportingYear', e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm disabled:bg-slate-50"
                  />
                </label>

                <div className="text-xs">
                  <span className="block font-medium text-slate-700">IPCC GWP Assessment</span>
                  <div className="mt-1 grid grid-cols-2 gap-1 rounded-md border border-slate-300 bg-slate-50 p-1">
                    {(['AR5', 'AR6'] as GwpSet[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => handleGwpToggle(g)}
                        className={`rounded py-1.5 text-xs font-semibold transition-colors ${
                          paramDraft.gwpSet === g
                            ? 'bg-[#0B192C] text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 font-data text-[11px] text-slate-500">
                    CH₄ = {summary.derived.gwp.ch4} · N₂O = {summary.derived.gwp.n2o} (100-yr)
                  </p>
                </div>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <h4 className="text-xs font-semibold text-slate-800">
                  Scope 2 — Purchased Electricity Grid Factor
                </h4>
                <label className="mt-2 block text-xs">
                  <span className="text-slate-600">
                    Grid Emission Factor (kg CO₂e / kWh) — leave blank if not set
                  </span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    disabled={!canEdit}
                    value={gridFactorText}
                    onChange={(e) => {
                      setGridFactorText(e.target.value);
                      setParamDirty(true);
                    }}
                    placeholder="Blank (defaults to 0 until set)"
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm disabled:bg-slate-50"
                  />
                </label>
                {summary.gridFactorUnset && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Grid factor not set. Scope 2 electricity emissions calculate as 0.00 tCO₂e until
                    a factor is configured.
                  </p>
                )}
              </div>
            </div>

            {/* Gas & Fuel Properties */}
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Gas & Fuel Properties</h3>
                <span
                  className={`rounded px-2 py-0.5 font-data text-[11px] font-medium ${
                    summary.compositionValid
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  Sum: {summary.compositionSum.toFixed(3)}{' '}
                  {summary.compositionValid ? 'OK' : '≠ 1.000'}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
                <label>
                  <span className="font-medium text-slate-700">CH₄ mole frac</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    disabled={!canEdit}
                    value={paramDraft.ch4MoleFraction}
                    onChange={(e) => updateNumParam('ch4MoleFraction', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label>
                  <span className="font-medium text-slate-700">C₂H₆ mole frac</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    disabled={!canEdit}
                    value={paramDraft.c2h6MoleFraction}
                    onChange={(e) => updateNumParam('c2h6MoleFraction', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label>
                  <span className="font-medium text-slate-700">C₃H₈ mole frac</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="1"
                    disabled={!canEdit}
                    value={paramDraft.c3h8MoleFraction}
                    onChange={(e) => updateNumParam('c3h8MoleFraction', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <label>
                  <span className="font-medium text-slate-700">Molar vol (Sm³/kmol)</span>
                  <input
                    type="number"
                    step="0.001"
                    disabled={!canEdit}
                    value={paramDraft.molarVolumeSm3PerKmol}
                    onChange={(e) => updateNumParam('molarVolumeSm3PerKmol', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label>
                  <span className="font-medium text-slate-700">Flare efficiency (0–1)</span>
                  <input
                    type="number"
                    step="0.005"
                    min="0"
                    max="1"
                    disabled={!canEdit}
                    value={paramDraft.flareEfficiency}
                    onChange={(e) => updateNumParam('flareEfficiency', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label>
                  <span className="font-medium text-slate-700">Diesel density (kg/L)</span>
                  <input
                    type="number"
                    step="0.0001"
                    disabled={!canEdit}
                    value={paramDraft.dieselDensityKgPerL}
                    onChange={(e) => updateNumParam('dieselDensityKgPerL', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label>
                  <span className="font-medium text-slate-700">LHV CH₄ (MJ/Sm³)</span>
                  <input
                    type="number"
                    step="0.1"
                    disabled={!canEdit}
                    value={paramDraft.lhvCh4MjPerSm3}
                    onChange={(e) => updateNumParam('lhvCh4MjPerSm3', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label>
                  <span className="font-medium text-slate-700">LHV C₂H₆ (MJ/Sm³)</span>
                  <input
                    type="number"
                    step="0.1"
                    disabled={!canEdit}
                    value={paramDraft.lhvC2h6MjPerSm3}
                    onChange={(e) => updateNumParam('lhvC2h6MjPerSm3', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label>
                  <span className="font-medium text-slate-700">LHV C₃H₈ (MJ/Sm³)</span>
                  <input
                    type="number"
                    step="0.1"
                    disabled={!canEdit}
                    value={paramDraft.lhvC3h8MjPerSm3}
                    onChange={(e) => updateNumParam('lhvC3h8MjPerSm3', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label>
                  <span className="font-medium text-slate-700">Diesel NCV (MJ/kg)</span>
                  <input
                    type="number"
                    step="0.1"
                    disabled={!canEdit}
                    value={paramDraft.dieselNcvMjPerKg}
                    onChange={(e) => updateNumParam('dieselNcvMjPerKg', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* API Compendium 2021 Emission Factors */}
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">
              API Compendium 2021 Emission Factors & Refrigerant GWPs
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-3">
              <div className="space-y-3 text-xs">
                <div className="font-semibold text-slate-800">Fuel Gas (kg / GJ)</div>
                <label className="block">
                  <span className="text-slate-600">CO₂</span>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={paramDraft.fuelGasEfCo2}
                    onChange={(e) => updateNumParam('fuelGasEfCo2', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600">CH₄</span>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={paramDraft.fuelGasEfCh4}
                    onChange={(e) => updateNumParam('fuelGasEfCh4', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600">N₂O</span>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={paramDraft.fuelGasEfN2o}
                    onChange={(e) => updateNumParam('fuelGasEfN2o', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
              </div>

              <div className="space-y-3 text-xs">
                <div className="font-semibold text-slate-800">Diesel (kg / GJ)</div>
                <label className="block">
                  <span className="text-slate-600">CO₂</span>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={paramDraft.dieselEfCo2}
                    onChange={(e) => updateNumParam('dieselEfCo2', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600">CH₄</span>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={paramDraft.dieselEfCh4}
                    onChange={(e) => updateNumParam('dieselEfCh4', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600">N₂O</span>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={paramDraft.dieselEfN2o}
                    onChange={(e) => updateNumParam('dieselEfN2o', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
              </div>

              <div className="space-y-3 text-xs">
                <div className="font-semibold text-slate-800">Refrigerants (kg CO₂e / kg)</div>
                <label className="block">
                  <span className="text-slate-600">R-134a GWP</span>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={paramDraft.gwpR134a}
                    onChange={(e) => updateNumParam('gwpR134a', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600">R-410A GWP</span>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={paramDraft.gwpR410a}
                    onChange={(e) => updateNumParam('gwpR410a', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-600">R-32 GWP</span>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={paramDraft.gwpR32}
                    onChange={(e) => updateNumParam('gwpR32', e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-data disabled:bg-slate-50"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Read-only Derived Factors Table */}
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Derived Emission Factors (Live Read-Only Preview)
              </h3>
              <p className="text-xs text-slate-500">
                Applied directly to Daily Log activity inputs (Daily tCO₂e = Σ Activity × Derived
                Factor ÷ 1,000)
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-4 py-2.5">Activity Source</th>
                    <th className="px-3 py-2.5">Scope</th>
                    <th className="px-3 py-2.5">Unit</th>
                    <th className="px-3 py-2.5 text-right">CO₂ (kg/unit)</th>
                    <th className="px-3 py-2.5 text-right">CH₄ (kg/unit)</th>
                    <th className="px-3 py-2.5 text-right">N₂O (kg/unit)</th>
                    <th className="px-3 py-2.5 text-right">Derived CO₂e (kg/unit)</th>
                    <th className="px-4 py-2.5">Formula Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-data">
                  {summary.derived.list.map((d) => (
                    <tr key={d.key}>
                      <td className="px-4 py-2 font-sans font-medium text-slate-900">{d.label}</td>
                      <td className="px-3 py-2 font-sans">Scope {d.scope}</td>
                      <td className="px-3 py-2 font-sans text-slate-600">{d.unit}</td>
                      <td className="px-3 py-2 text-right">{formatNum(d.co2KgPerUnit, 5)}</td>
                      <td className="px-3 py-2 text-right">{formatNum(d.ch4KgPerUnit, 6)}</td>
                      <td className="px-3 py-2 text-right">{formatNum(d.n2oKgPerUnit, 6)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-[#0284C7]">
                        {formatNum(d.co2eKgPerUnit, 4)}
                      </td>
                      <td className="px-4 py-2 font-sans text-[11px] text-slate-500">{d.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </form>
      )}

      {/* TAB 6: BASIS & SOURCES */}
      {activeTab === 'basis' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 text-xs leading-relaxed text-slate-600">
            <h2 className="text-sm font-semibold text-slate-900">
              Methodology — API Compendium 2021 (Tier 1)
            </h2>
            <p>
              This module digitizes all 7 sheets of{' '}
              <span className="font-medium text-slate-900">
                SEPAT FPSO GHG Tracking & Calculation (API Compendium 2021).xlsx
              </span>
              . All daily totals, monthly roll-ups, gas splits, and intensity KPIs calculate
              dynamically using TypeScript formulas—no hardcoded summary numbers exist.
            </p>
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="font-semibold text-slate-900">Scope Definitions</div>
              <p>
                <strong>Scope 1 (Direct Emissions):</strong> Stationary fuel gas combustion, diesel
                combustion, gas flaring (CO₂ + unburned CH₄ slip), cold gas venting, fugitive
                methane leaks, and HVAC/refrigerant top-ups (R-134a, R-410A, R-32).
              </p>
              <p>
                <strong>Scope 2 (Indirect Emissions):</strong> Purchased onshore/grid electricity
                (kWh) multiplied by the location-based grid emission factor configured in{' '}
                <em>Parameters</em>.
              </p>
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="font-semibold text-slate-900">Sanity Checks & Reference Values</div>
              <p>
                At default gas composition (CH₄ 80%, C₂H₆ 15%, C₃H₈ 5%), molar volume{' '}
                <span className="font-data">23.645 Sm³/kmol</span> (15.56°C, 1 atm), and 98% flare
                destruction efficiency, the live derived flaring factor is{' '}
                <span className="font-data font-semibold text-slate-900">
                  {formatNum(summary.derived.byKey.gasFlaredSm3.co2eKgPerUnit, 3)} kg CO₂e / Sm³
                </span>{' '}
                (typical offshore reference range ~2.5–2.8 kg CO₂e / Sm³ depending on C₂+ content
                and GWP set).
              </p>
            </div>
          </div>

          <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 text-xs leading-relaxed text-slate-600">
            <h2 className="text-sm font-semibold text-slate-900">
              Key Assumptions & Known Data Gaps
            </h2>
            <ul className="list-disc space-y-2 pl-4">
              <li>
                <strong>Blank Grid Emission Factor:</strong> The Scope 2 grid factor defaults to
                blank (<span className="font-data">null</span>) until confirmed for the specific
                onshore yard or regional grid (e.g., Peninsular Malaysia TNB / SEB). Scope 2 shows
                an amber warning badge while unset.
              </li>
              <li>
                <strong>Default Gas Composition:</strong> Mole fractions default to{' '}
                <span className="font-data">0.80 CH₄ / 0.15 C₂H₆ / 0.05 C₃H₈</span>. Replace with
                laboratory gas chromatography composition from SEPAT FPSO when available. A live
                warning triggers if fractions do not sum to <span className="font-data">1.000</span>.
              </li>
              <li>
                <strong>GWP Selection:</strong> Toggling between IPCC <strong>AR5</strong> (CH₄=28,
                N₂O=265) and <strong>AR6</strong> (CH₄=29.8, N₂O=273) updates all historical and
                current calculations instantly.
              </li>
              <li>
                <strong>Intensity Denominators:</strong> Annual crude oil/production throughput
                (bbl) and manhours worked (hrs) are entered in <em>Monthly Roll-up</em> and drive{' '}
                <span className="font-data">kg CO₂e / boe</span>,{' '}
                <span className="font-data">tCO₂e / 1,000 bbl</span>, and{' '}
                <span className="font-data">kg CO₂e / manhour</span>.
              </li>
              <li>
                <strong>Standard Units:</strong> Volume in Sm³ (standard cubic metres), liquid fuel
                in litres (L), mass in kg, electricity in kWh, and reported emissions in metric
                tonnes CO₂ equivalent (tCO₂e).
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Manual Entry / Edit SlideDrawer */}
      <SlideDrawer
        open={drawerOpen}
        wide
        title={editingId ? `Edit GHG Daily Entry (${formState.date})` : 'Add GHG Daily Entry'}
        subtitle="Activity values automatically convert to Daily Total (tCO₂e) and Cumulative YTD"
        onClose={() => setDrawerOpen(false)}
      >
        <form onSubmit={(e) => void handleSubmitLog(e)} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium text-slate-700">Date *</span>
              <input
                type="date"
                required
                value={formState.date}
                onChange={(e) => setFormState((p) => ({ ...p, date: e.target.value }))}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="font-medium text-slate-700">Purchased electricity (kWh) — S2</span>
              <input
                type="number"
                step="any"
                min="0"
                value={formState.electricityKwh}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, electricityKwh: Number(e.target.value) || 0 }))
                }
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm"
              />
            </label>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <div className="mb-2 font-semibold text-slate-800">Scope 1 Combustion & Flaring</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-slate-600">Fuel gas combusted (Sm³)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.fuelGasSm3}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, fuelGasSm3: Number(e.target.value) || 0 }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm"
                />
              </label>
              <label className="block">
                <span className="text-slate-600">Diesel combusted (L)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.dieselL}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, dieselL: Number(e.target.value) || 0 }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm"
                />
              </label>
              <label className="block">
                <span className="text-slate-600">Gas flared (Sm³)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.gasFlaredSm3}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, gasFlaredSm3: Number(e.target.value) || 0 }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm"
                />
              </label>
              <label className="block">
                <span className="text-slate-600">Gas vented (Sm³)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.gasVentedSm3}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, gasVentedSm3: Number(e.target.value) || 0 }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-data text-sm"
                />
              </label>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <div className="mb-2 font-semibold text-slate-800">Fugitive & Refrigerants</div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="block">
                <span className="text-slate-600">Fugitive CH₄ (kg)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.fugitiveCh4Kg}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, fugitiveCh4Kg: Number(e.target.value) || 0 }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-data text-sm"
                />
              </label>
              <label className="block">
                <span className="text-slate-600">R-134a (kg)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.r134aKg}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, r134aKg: Number(e.target.value) || 0 }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-data text-sm"
                />
              </label>
              <label className="block">
                <span className="text-slate-600">R-410A (kg)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.r410aKg}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, r410aKg: Number(e.target.value) || 0 }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-data text-sm"
                />
              </label>
              <label className="block">
                <span className="text-slate-600">R-32 (kg)</span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={formState.r32Kg}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, r32Kg: Number(e.target.value) || 0 }))
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 font-data text-sm"
                />
              </label>
            </div>
          </div>

          <label className="block">
            <span className="font-medium text-slate-700">Operational Notes</span>
            <textarea
              rows={2}
              value={formState.notes || ''}
              onChange={(e) => setFormState((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Optional remarks (e.g., separator blowdown, HVAC maintenance, offloading)"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingLog}
              className="rounded-md bg-[#0284C7] px-4 py-2 text-xs font-medium text-white hover:bg-[#0369A1] disabled:opacity-50"
            >
              {savingLog ? 'Saving...' : editingId ? 'Update Entry' : 'Save Daily Entry'}
            </button>
          </div>
        </form>
      </SlideDrawer>

      {/* Bulk Excel Upload Modal */}
      <ExcelUploadModal<GhgDailyLogRecord>
        open={uploadOpen}
        title="Bulk Upload GHG Daily Activity Log (.xlsx)"
        subtitle="Upload your SEPAT FPSO GHG Tracking & Calculation workbook or template"
        templateFilename={`SEPAT_FPSO_GHG_Daily_Log_Template_${effectiveParams.reportingYear}.xlsx`}
        templateSheetName="Daily Log"
        templateHeaders={GHG_TEMPLATE_HEADERS}
        templateSampleRow={[
          `${effectiveParams.reportingYear}-01-01`,
          18500,
          1400,
          2500,
          100,
          12,
          0,
          0,
          0,
          300,
          'Normal production',
        ]}
        preferredSheetHints={['daily', 'log', 'ghg']}
        previewColumns={[
          { key: 'date', label: 'Date' },
          { key: 'fuelGasSm3', label: 'Fuel Gas (Sm³)' },
          { key: 'dieselL', label: 'Diesel (L)' },
          { key: 'gasFlaredSm3', label: 'Flared (Sm³)' },
          { key: 'gasVentedSm3', label: 'Vented (Sm³)' },
          { key: 'electricityKwh', label: 'Elec (kWh)' },
        ]}
        parseSheet={(rows) => parseGhgRows(rows)}
        onImport={onBulkImportLogs}
        onClose={() => setUploadOpen(false)}
      />

      {/* Admin Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Move GHG Daily Entry to Trash?"
        description={`This will move the GHG activity log for ${deleteTarget?.date || ''} to the Admin Trash where it can be restored or permanently deleted.`}
        confirmLabel="Move to Trash"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
