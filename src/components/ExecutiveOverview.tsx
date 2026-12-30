import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Clock,
  GitBranch,
  GraduationCap,
  Leaf,
  Recycle,
  Scale,
  ShieldCheck,
} from 'lucide-react';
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
import {
  computeIncidentSummary,
  computeLeadingSummary,
  computeLegalSummary,
  computeMocRows,
  computeMocSummary,
  computeSwRows,
  computeSwSummaryForMonth,
  computeTrainingSummary,
} from '../lib/calculations';
import { computeGhgSummary, formatNum } from '../lib/ghgCalculations';
import { PROJECT_TITLE } from '../lib/constants';
import type {
  AppSettings,
  GhgDailyLogRecord,
  GhgDenominatorsRecord,
  GhgParametersRecord,
  HsePerformanceRecord,
  IncidentRecord,
  LeadingIndicatorRecord,
  LegalRecord,
  MocRecord,
  NavModuleId,
  SwMovementRecord,
  SwRefDataRecord,
  TrainingRoleRecord,
} from '../lib/types';

interface ExecutiveOverviewProps {
  incidents: IncidentRecord[];
  performance: HsePerformanceRecord[];
  legal: LegalRecord[];
  mocRecords: MocRecord[];
  swMovements: SwMovementRecord[];
  swRefData: SwRefDataRecord[];
  leading: LeadingIndicatorRecord[];
  training: TrainingRoleRecord[];
  ghgLogs: GhgDailyLogRecord[];
  ghgParams: GhgParametersRecord;
  ghgDenominators: GhgDenominatorsRecord;
  settings: AppSettings;
  pendingUsersCount: number;
  isAdmin: boolean;
  onNavigate: (m: NavModuleId) => void;
  onSeedDemo?: () => void;
  seeding?: boolean;
}

export const ExecutiveOverview: React.FC<ExecutiveOverviewProps> = ({
  incidents,
  performance,
  legal,
  mocRecords,
  swMovements,
  swRefData,
  leading,
  training,
  ghgLogs,
  ghgParams,
  ghgDenominators,
  settings,
  pendingUsersCount,
  isAdmin,
  onNavigate,
  onSeedDemo,
  seeding,
}) => {
  const incSummary = computeIncidentSummary(incidents);
  const legalSummary = computeLegalSummary(legal);
  const mocRows = computeMocRows(mocRecords, settings.mocOverdueDays);
  const mocSummary = computeMocSummary(mocRows);
  const swRows = computeSwRows(swMovements, swRefData, settings.swStorageAlertDays);
  const currentMonth = new Date().toISOString().slice(0, 7);
  const latestSwMonth =
    swRows.length > 0
      ? swRows.map((r) => r.month).filter(Boolean).sort().slice(-1)[0] || currentMonth
      : currentMonth;
  const swSummary = computeSwSummaryForMonth(swRows, latestSwMonth, settings.swDiversionTargetPct);
  const leadSummary = computeLeadingSummary(leading);
  const trainSummary = computeTrainingSummary(training);
  const ghgSummary = computeGhgSummary(ghgLogs, ghgParams, ghgDenominators);

  const manHoursRow = performance.find((p) =>
    p.indicator.toLowerCase().includes('man-hour'),
  );
  const totalManHours = manHoursRow ? manHoursRow.ytd || manHoursRow.total : 0;

  const isEmpty =
    incidents.length === 0 &&
    performance.length === 0 &&
    legal.length === 0 &&
    mocRecords.length === 0 &&
    swMovements.length === 0 &&
    leading.length === 0 &&
    training.length === 0 &&
    ghgLogs.length === 0;

  const domainChartData = legalSummary.byDomain.map((d) => ({
    name: d.domain
      .replace(' REQUIREMENTS', '')
      .replace('SAFETY & SECURITY', 'Safety'),
    score: d.score,
  }));

  const alerts: Array<{
    title: string;
    detail: string;
    severity: 'red' | 'amber';
    target: NavModuleId;
  }> = [];

  if (mocSummary.overdueCount > 0) {
    alerts.push({
      title: `${mocSummary.overdueCount} Overdue MOC item${mocSummary.overdueCount > 1 ? 's' : ''}`,
      detail: `Open beyond ${settings.mocOverdueDays}-day ageing threshold`,
      severity: 'red',
      target: 'moc',
    });
  }
  if (incSummary.lateCount > 0) {
    alerts.push({
      title: `${incSummary.lateCount} Late Incident Submission${incSummary.lateCount > 1 ? 's' : ''}`,
      detail: 'Submission date exceeded reporting deadline',
      severity: 'red',
      target: 'incidents',
    });
  }
  if (legalSummary.nonCompliant > 0) {
    alerts.push({
      title: `${legalSummary.nonCompliant} Non-Compliant Legal Item${legalSummary.nonCompliant > 1 ? 's' : ''}`,
      detail: 'HSE-REG-0001 requires corrective action',
      severity: 'red',
      target: 'legal',
    });
  }
  if (swSummary.alertCount > 0) {
    alerts.push({
      title: `${swSummary.alertCount} Waste Storage Alert${swSummary.alertCount > 1 ? 's' : ''}`,
      detail: `Stored over ${settings.swStorageAlertDays} days`,
      severity: 'amber',
      target: 'scheduled_waste',
    });
  }
  if (trainSummary.expiringAlerts > 0) {
    alerts.push({
      title: `${trainSummary.expiringAlerts} Role${trainSummary.expiringAlerts > 1 ? 's' : ''} with Expiring Certificates`,
      detail: 'Due for renewal within 60 days',
      severity: 'amber',
      target: 'training',
    });
  }
  if (isAdmin && pendingUsersCount > 0) {
    alerts.push({
      title: `${pendingUsersCount} Pending User Approval${pendingUsersCount > 1 ? 's' : ''}`,
      detail: 'Awaiting administrator review in Admin & Access',
      severity: 'amber',
      target: 'admin',
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Executive HSSE Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {PROJECT_TITLE} · Consolidated view across 8 HSSE modules
          </p>
        </div>
        {isEmpty && isAdmin && onSeedDemo && (
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedDemo}
            className="inline-flex shrink-0 items-center gap-2 rounded-md bg-[#0B192C] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#132742] disabled:opacity-60"
          >
            {seeding ? 'Loading Sample Data...' : 'Load Sample Demo Data'}
          </button>
        )}
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <button
          type="button"
          onClick={() => onNavigate('performance')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Project Man-hours</span>
            <BarChart3 className="h-4 w-4 text-[#0284C7]" />
          </div>
          <div className="mt-2 font-data text-2xl font-semibold text-slate-900">
            {totalManHours.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {performance.length} KPIs tracked · SMSB & Contractors
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('incidents')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Recorded Incidents</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 font-data text-2xl font-semibold text-slate-900">
            {incSummary.total}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {incSummary.psmCount} PSM-related · {incSummary.lateCount} late submissions
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('legal')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Legal Compliance Score</span>
            <Scale className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-data text-2xl font-semibold text-slate-900">
            {legalSummary.score}%
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {legalSummary.compliant} compliant · {legalSummary.nonCompliant} non-compliant
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('moc')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Open MOCs</span>
            <GitBranch className="h-4 w-4 text-[#0284C7]" />
          </div>
          <div className="mt-2 font-data text-2xl font-semibold text-slate-900">
            {mocSummary.openCount}{' '}
            <span className="text-sm font-normal text-slate-400">open</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {mocSummary.overdueCount} overdue (&gt;{settings.mocOverdueDays}d)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('scheduled_waste')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>3R Waste Rate</span>
            <Recycle className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-data text-2xl font-semibold text-slate-900">
            {swSummary.diversionRate}%
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {swSummary.onTarget ? 'On target' : 'Below target'} ({settings.swDiversionTargetPct}%)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ghg')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between gap-1 text-xs font-medium text-slate-500">
            <span>Total GHG Emissions (YTD)</span>
            <Leaf className="h-4 w-4 shrink-0 text-emerald-600" />
          </div>
          <div className="mt-2 font-data text-2xl font-semibold text-slate-900">
            {formatNum(ghgSummary.totalTco2e, 2)}{' '}
            <span className="text-xs font-normal text-slate-400">tCO₂e</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            S1: {formatNum(ghgSummary.scope1Tco2e, 1)} · S2: {formatNum(ghgSummary.scope2Tco2e, 1)}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            {ghgSummary.gridFactorUnset && (
              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">
                Grid factor not set
              </span>
            )}
            <span className="font-data text-slate-500">
              {ghgSummary.activeDays} active day{ghgSummary.activeDays === 1 ? '' : 's'}
            </span>
          </div>
        </button>
      </div>

      {/* Main Analytics + Action Alerts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Legal & Regulatory Compliance by Domain
              </h2>
              <p className="text-xs text-slate-500">
                HSE-REG-0001 · Percentage score across 7 regulatory domains
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('legal')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0284C7] hover:underline"
            >
              Open Register
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={domainChartData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [`${value}%`, 'Compliance Score']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="score" radius={[4, 4, 0, 0]} maxBarSize={42}>
                  {domainChartData.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={
                        entry.score >= 85
                          ? '#10B981'
                          : entry.score >= 60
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

        <div className="rounded-lg border border-slate-200 bg-white p-5 xl:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Active HSSE Alerts</h2>
            <span className="font-data text-xs text-slate-500">{alerts.length} open</span>
          </div>
          {alerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <ShieldCheck className="h-8 w-8 text-emerald-600" />
              <p className="mt-2 text-sm font-medium text-slate-900">No Active Threshold Alerts</p>
              <p className="mt-1 text-xs text-slate-500">
                {isEmpty
                  ? 'Add records or load sample demo data to activate monitoring.'
                  : 'All monitored compliance, MOC, waste, and training thresholds are on track.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {alerts.map((a, i) => (
                <li key={i} className="py-3 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => onNavigate(a.target)}
                    className="group flex w-full items-start justify-between gap-3 text-left"
                  >
                    <div className="flex items-start gap-2.5">
                      {a.severity === 'red' ? (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      ) : (
                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      )}
                      <div>
                        <div className="text-xs font-semibold text-slate-900 group-hover:text-[#0284C7]">
                          {a.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">{a.detail}</div>
                      </div>
                    </div>
                    <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#0284C7]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Bottom Module Summary Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('leading')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Leading Indicator Plan</span>
            <Activity className="h-4 w-4 text-[#0284C7]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-data text-2xl font-semibold text-slate-900">
              {leadSummary.pctVsDue}%
            </span>
            <span className="text-xs text-slate-500">vs. Due to Date</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${
                leadSummary.pctVsDue >= 85
                  ? 'bg-emerald-500'
                  : leadSummary.pctVsDue >= 60
                    ? 'bg-amber-500'
                    : 'bg-red-500'
              }`}
              style={{ width: `${Math.min(100, leadSummary.pctVsDue)}%` }}
            />
          </div>
          <p className="mt-2 font-data text-[11px] text-slate-500">
            {leadSummary.totalActual} executed / {leadSummary.totalDue} due · Baseline through Sep 2028
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('training')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">HSE Training Matrix</span>
            <GraduationCap className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-data text-2xl font-semibold text-slate-900">
              {trainSummary.compliancePct}%
            </span>
            <span className="text-xs text-slate-500">workforce certified</span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#0284C7]"
              style={{ width: `${Math.min(100, trainSummary.compliancePct)}%` }}
            />
          </div>
          <p className="mt-2 font-data text-[11px] text-slate-500">
            {trainSummary.rolesCount} roles · M:{trainSummary.codeM} C:{trainSummary.codeC} R:
            {trainSummary.codeR} S:{trainSummary.codeS}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('scheduled_waste')}
          className="rounded-lg border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Scheduled Waste ({latestSwMonth})
            </span>
            <GitBranch className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-data text-2xl font-semibold text-slate-900">
              {swSummary.diversionRate}%
            </span>
            <span
              className={`text-xs font-medium ${
                swSummary.onTarget ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {swSummary.onTarget ? 'On target' : 'Below target'} ({settings.swDiversionTargetPct}%)
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${swSummary.onTarget ? 'bg-emerald-500' : 'bg-amber-500'}`}
              style={{ width: `${Math.min(100, swSummary.diversionRate)}%` }}
            />
          </div>
          <p className="mt-2 font-data text-[11px] text-slate-500">
            Gen: {swSummary.generated} MT · 3R: {swSummary.total3R} MT · Closing:{' '}
            {swSummary.closingBalance} MT
          </p>
        </button>
      </div>

      {/* Compact GHG Monthly Trend & Intensity Card */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                GHG Monthly Trend (tCO₂e) · FY {ghgSummary.reportingYear}
              </h2>
              {ghgSummary.gridFactorUnset && (
                <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                  Grid factor not set
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Scope 1 + 2 emissions ·{' '}
              {ghgSummary.kgCo2ePerBoe !== null
                ? `Intensity: ${formatNum(ghgSummary.kgCo2ePerBoe, 2)} kg CO₂e / boe`
                : ghgSummary.kgCo2ePerManhour !== null
                  ? `Intensity: ${formatNum(ghgSummary.kgCo2ePerManhour, 3)} kg CO₂e / manhour`
                  : `${formatNum(ghgSummary.totalTco2e, 2)} tCO₂e · ${ghgSummary.activeDays} active days`}
              {ghgSummary.kgCo2ePerBoe !== null && ghgSummary.kgCo2ePerManhour !== null
                ? ` · ${formatNum(ghgSummary.kgCo2ePerManhour, 3)} kg CO₂e / manhour`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('ghg')}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#0284C7] hover:underline"
          >
            View GHG Module
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={ghgSummary.monthlyTrend}
              margin={{ top: 6, right: 10, left: -12, bottom: 4 }}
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
                formatter={(value: unknown) => [
                  `${formatNum(Number(value) || 0, 2)} tCO₂e`,
                  'Total Emissions',
                ]}
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="total" fill="#0B192C" radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
