import type {
  GhgDailyLogRecord,
  GhgDenominatorsRecord,
  GhgParametersRecord,
  GwpSet,
} from './types';

export const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const MOLAR_MASS_CO2 = 44.01;
export const MOLAR_MASS_CH4 = 16.043;

export interface GwpValues {
  ch4: number;
  n2o: number;
}

export function getGwpValues(gwpSet: GwpSet): GwpValues {
  if (gwpSet === 'AR6') {
    return { ch4: 29.8, n2o: 273 };
  }
  return { ch4: 28, n2o: 265 };
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export type GhgActivityKey =
  | 'fuelGasSm3'
  | 'dieselL'
  | 'gasFlaredSm3'
  | 'gasVentedSm3'
  | 'fugitiveCh4Kg'
  | 'r134aKg'
  | 'r410aKg'
  | 'r32Kg'
  | 'electricityKwh';

export interface DerivedUnitFactor {
  key: GhgActivityKey;
  label: string;
  unit: string;
  scope: 1 | 2;
  co2KgPerUnit: number;
  ch4KgPerUnit: number;
  n2oKgPerUnit: number;
  co2eKgPerUnit: number;
  note: string;
}

export interface DerivedFactorsResult {
  gwp: GwpValues;
  compositionSum: number;
  compositionValid: boolean;
  fuelGasLhvMjPerSm3: number;
  dieselGjPerL: number;
  byKey: Record<GhgActivityKey, DerivedUnitFactor>;
  list: DerivedUnitFactor[];
  gridFactorUnset: boolean;
}

export function computeDerivedFactors(params: GhgParametersRecord): DerivedFactorsResult {
  const gwp = getGwpValues(params.gwpSet);
  const vm = params.molarVolumeSm3PerKmol > 0 ? params.molarVolumeSm3PerKmol : 23.645;
  const eff = Math.min(1, Math.max(0, params.flareEfficiency));
  const xCh4 = Number(params.ch4MoleFraction) || 0;
  const xC2h6 = Number(params.c2h6MoleFraction) || 0;
  const xC3h8 = Number(params.c3h8MoleFraction) || 0;

  const compositionSum = xCh4 + xC2h6 + xC3h8;
  const compositionValid = Math.abs(compositionSum - 1) <= 0.001;

  // Fuel gas: LHV weighted by mole fraction (MJ/Sm3 -> GJ/Sm3)
  const fuelGasLhvMjPerSm3 =
    xCh4 * params.lhvCh4MjPerSm3 +
    xC2h6 * params.lhvC2h6MjPerSm3 +
    xC3h8 * params.lhvC3h8MjPerSm3;
  const fuelGasGjPerSm3 = fuelGasLhvMjPerSm3 / 1000;
  const fuelCo2 = fuelGasGjPerSm3 * params.fuelGasEfCo2;
  const fuelCh4 = fuelGasGjPerSm3 * params.fuelGasEfCh4;
  const fuelN2o = fuelGasGjPerSm3 * params.fuelGasEfN2o;
  const fuelCo2e = fuelCo2 + fuelCh4 * gwp.ch4 + fuelN2o * gwp.n2o;

  // Diesel: density (kg/L) * NCV (MJ/kg) / 1000 -> GJ/L
  const dieselGjPerL = (params.dieselDensityKgPerL * params.dieselNcvMjPerKg) / 1000;
  const dieselCo2 = dieselGjPerL * params.dieselEfCo2;
  const dieselCh4 = dieselGjPerL * params.dieselEfCh4;
  const dieselN2o = dieselGjPerL * params.dieselEfN2o;
  const dieselCo2e = dieselCo2 + dieselCh4 * gwp.ch4 + dieselN2o * gwp.n2o;

  // Flaring: stoichiometric CO2 at flare destruction efficiency + unburned CH4 slip
  const carbonMolesPerGasMole = xCh4 + 2 * xC2h6 + 3 * xC3h8;
  const flareCo2 = (1 / vm) * carbonMolesPerGasMole * eff * MOLAR_MASS_CO2;
  const flareCh4 = (1 / vm) * xCh4 * (1 - eff) * MOLAR_MASS_CH4;
  const flareCo2e = flareCo2 + flareCh4 * gwp.ch4;

  // Venting: CH4 mole fraction converted using standard molar volume
  const ventCh4 = (1 / vm) * xCh4 * MOLAR_MASS_CH4;
  const ventCo2e = ventCh4 * gwp.ch4;

  // Fugitive methane (kg CH4)
  const fugCh4 = 1;
  const fugCo2e = gwp.ch4;

  // Refrigerants (kg)
  const r134aCo2e = Number(params.gwpR134a) || 0;
  const r410aCo2e = Number(params.gwpR410a) || 0;
  const r32Co2e = Number(params.gwpR32) || 0;

  // Purchased electricity (kWh)
  const gridFactorUnset =
    params.gridFactorKgPerKwh === null ||
    params.gridFactorKgPerKwh === undefined ||
    Number.isNaN(Number(params.gridFactorKgPerKwh));
  const elecCo2e = gridFactorUnset ? 0 : Number(params.gridFactorKgPerKwh);

  const byKey: Record<GhgActivityKey, DerivedUnitFactor> = {
    fuelGasSm3: {
      key: 'fuelGasSm3',
      label: 'Fuel gas combusted',
      unit: 'Sm³',
      scope: 1,
      co2KgPerUnit: fuelCo2,
      ch4KgPerUnit: fuelCh4,
      n2oKgPerUnit: fuelN2o,
      co2eKgPerUnit: fuelCo2e,
      note: `LHV ${fuelGasLhvMjPerSm3.toFixed(2)} MJ/Sm³ × API 2021 EFs`,
    },
    dieselL: {
      key: 'dieselL',
      label: 'Diesel combusted',
      unit: 'L',
      scope: 1,
      co2KgPerUnit: dieselCo2,
      ch4KgPerUnit: dieselCh4,
      n2oKgPerUnit: dieselN2o,
      co2eKgPerUnit: dieselCo2e,
      note: `NCV ${(dieselGjPerL * 1000).toFixed(2)} MJ/L × API 2021 EFs`,
    },
    gasFlaredSm3: {
      key: 'gasFlaredSm3',
      label: 'Gas flared',
      unit: 'Sm³',
      scope: 1,
      co2KgPerUnit: flareCo2,
      ch4KgPerUnit: flareCh4,
      n2oKgPerUnit: 0,
      co2eKgPerUnit: flareCo2e,
      note: `Stoichiometric CO₂ (${(eff * 100).toFixed(1)}% eff.) + CH₄ slip`,
    },
    gasVentedSm3: {
      key: 'gasVentedSm3',
      label: 'Gas vented',
      unit: 'Sm³',
      scope: 1,
      co2KgPerUnit: 0,
      ch4KgPerUnit: ventCh4,
      n2oKgPerUnit: 0,
      co2eKgPerUnit: ventCo2e,
      note: `x(CH₄)=${xCh4.toFixed(2)} ÷ ${vm} Sm³/kmol × 16.043`,
    },
    fugitiveCh4Kg: {
      key: 'fugitiveCh4Kg',
      label: 'Fugitive methane',
      unit: 'kg CH₄',
      scope: 1,
      co2KgPerUnit: 0,
      ch4KgPerUnit: fugCh4,
      n2oKgPerUnit: 0,
      co2eKgPerUnit: fugCo2e,
      note: `Direct CH₄ × GWP (${gwp.ch4})`,
    },
    r134aKg: {
      key: 'r134aKg',
      label: 'R-134a top-up',
      unit: 'kg',
      scope: 1,
      co2KgPerUnit: 0,
      ch4KgPerUnit: 0,
      n2oKgPerUnit: 0,
      co2eKgPerUnit: r134aCo2e,
      note: 'HFC GWP direct CO₂e',
    },
    r410aKg: {
      key: 'r410aKg',
      label: 'R-410A top-up',
      unit: 'kg',
      scope: 1,
      co2KgPerUnit: 0,
      ch4KgPerUnit: 0,
      n2oKgPerUnit: 0,
      co2eKgPerUnit: r410aCo2e,
      note: 'HFC GWP direct CO₂e',
    },
    r32Kg: {
      key: 'r32Kg',
      label: 'R-32 top-up',
      unit: 'kg',
      scope: 1,
      co2KgPerUnit: 0,
      ch4KgPerUnit: 0,
      n2oKgPerUnit: 0,
      co2eKgPerUnit: r32Co2e,
      note: 'HFC GWP direct CO₂e',
    },
    electricityKwh: {
      key: 'electricityKwh',
      label: 'Purchased electricity',
      unit: 'kWh',
      scope: 2,
      co2KgPerUnit: 0,
      ch4KgPerUnit: 0,
      n2oKgPerUnit: 0,
      co2eKgPerUnit: elecCo2e,
      note: gridFactorUnset ? 'Grid factor not set (defaults to 0)' : 'Location-based grid EF',
    },
  };

  return {
    gwp,
    compositionSum,
    compositionValid,
    fuelGasLhvMjPerSm3,
    dieselGjPerL,
    byKey,
    list: Object.values(byKey),
    gridFactorUnset,
  };
}

export function getIsoDateParts(dateStr: string): { year: number; month: number; dayName: string } {
  if (!dateStr) return { year: 0, month: 0, dayName: '—' };
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return { year: 0, month: 0, dayName: '—' };
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    dayName: DAY_LABELS[d.getUTCDay()],
  };
}

export interface ComputedDailyGhgRow extends GhgDailyLogRecord {
  year: number;
  month: number;
  dayName: string;
  scope1Tco2e: number;
  scope2Tco2e: number;
  dailyTco2e: number;
  cumulativeYtdTco2e: number;
}

export function computeDailyTotals(
  logs: GhgDailyLogRecord[],
  params: GhgParametersRecord,
): ComputedDailyGhgRow[] {
  const derived = computeDerivedFactors(params);
  const f = derived.byKey;

  const sorted = [...logs].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  let runningByYear: Record<number, number> = {};

  return sorted.map((row) => {
    const { year, month, dayName } = getIsoDateParts(row.date);
    const scope1Kg =
      (Number(row.fuelGasSm3) || 0) * f.fuelGasSm3.co2eKgPerUnit +
      (Number(row.dieselL) || 0) * f.dieselL.co2eKgPerUnit +
      (Number(row.gasFlaredSm3) || 0) * f.gasFlaredSm3.co2eKgPerUnit +
      (Number(row.gasVentedSm3) || 0) * f.gasVentedSm3.co2eKgPerUnit +
      (Number(row.fugitiveCh4Kg) || 0) * f.fugitiveCh4Kg.co2eKgPerUnit +
      (Number(row.r134aKg) || 0) * f.r134aKg.co2eKgPerUnit +
      (Number(row.r410aKg) || 0) * f.r410aKg.co2eKgPerUnit +
      (Number(row.r32Kg) || 0) * f.r32Kg.co2eKgPerUnit;
    const scope2Kg = (Number(row.electricityKwh) || 0) * f.electricityKwh.co2eKgPerUnit;

    const scope1Tco2e = scope1Kg / 1000;
    const scope2Tco2e = scope2Kg / 1000;
    const dailyTco2e = scope1Tco2e + scope2Tco2e;

    const prev = runningByYear[year] || 0;
    const cumulativeYtdTco2e = prev + dailyTco2e;
    runningByYear[year] = cumulativeYtdTco2e;

    return {
      ...row,
      year,
      month,
      dayName,
      scope1Tco2e,
      scope2Tco2e,
      dailyTco2e,
      cumulativeYtdTco2e,
    };
  });
}

export interface MonthlyActivityRow {
  monthIndex: number; // 1..12
  monthLabel: string;
  fuelGasSm3: number;
  dieselL: number;
  gasFlaredSm3: number;
  gasVentedSm3: number;
  fugitiveCh4Kg: number;
  r134aKg: number;
  r410aKg: number;
  r32Kg: number;
  electricityKwh: number;
  daysRecorded: number;
}

export interface MonthlyRollupResult {
  months: MonthlyActivityRow[];
  annual: MonthlyActivityRow;
}

export function computeMonthlyRollup(
  logs: GhgDailyLogRecord[],
  reportingYear: number,
): MonthlyRollupResult {
  const months: MonthlyActivityRow[] = MONTH_LABELS.map((label, idx) => ({
    monthIndex: idx + 1,
    monthLabel: label,
    fuelGasSm3: 0,
    dieselL: 0,
    gasFlaredSm3: 0,
    gasVentedSm3: 0,
    fugitiveCh4Kg: 0,
    r134aKg: 0,
    r410aKg: 0,
    r32Kg: 0,
    electricityKwh: 0,
    daysRecorded: 0,
  }));

  logs.forEach((row) => {
    const { year, month } = getIsoDateParts(row.date);
    if (reportingYear && year !== reportingYear) return;
    if (month < 1 || month > 12) return;
    const bucket = months[month - 1];
    bucket.fuelGasSm3 += Number(row.fuelGasSm3) || 0;
    bucket.dieselL += Number(row.dieselL) || 0;
    bucket.gasFlaredSm3 += Number(row.gasFlaredSm3) || 0;
    bucket.gasVentedSm3 += Number(row.gasVentedSm3) || 0;
    bucket.fugitiveCh4Kg += Number(row.fugitiveCh4Kg) || 0;
    bucket.r134aKg += Number(row.r134aKg) || 0;
    bucket.r410aKg += Number(row.r410aKg) || 0;
    bucket.r32Kg += Number(row.r32Kg) || 0;
    bucket.electricityKwh += Number(row.electricityKwh) || 0;
    bucket.daysRecorded += 1;
  });

  const annual: MonthlyActivityRow = months.reduce<MonthlyActivityRow>(
    (acc, m) => ({
      monthIndex: 0,
      monthLabel: 'Annual Total',
      fuelGasSm3: acc.fuelGasSm3 + m.fuelGasSm3,
      dieselL: acc.dieselL + m.dieselL,
      gasFlaredSm3: acc.gasFlaredSm3 + m.gasFlaredSm3,
      gasVentedSm3: acc.gasVentedSm3 + m.gasVentedSm3,
      fugitiveCh4Kg: acc.fugitiveCh4Kg + m.fugitiveCh4Kg,
      r134aKg: acc.r134aKg + m.r134aKg,
      r410aKg: acc.r410aKg + m.r410aKg,
      r32Kg: acc.r32Kg + m.r32Kg,
      electricityKwh: acc.electricityKwh + m.electricityKwh,
      daysRecorded: acc.daysRecorded + m.daysRecorded,
    }),
    {
      monthIndex: 0,
      monthLabel: 'Annual Total',
      fuelGasSm3: 0,
      dieselL: 0,
      gasFlaredSm3: 0,
      gasVentedSm3: 0,
      fugitiveCh4Kg: 0,
      r134aKg: 0,
      r410aKg: 0,
      r32Kg: 0,
      electricityKwh: 0,
      daysRecorded: 0,
    },
  );

  return { months, annual };
}

export interface MonthlyEmissionRow {
  monthIndex: number;
  monthLabel: string;
  fuelGas: number;
  diesel: number;
  flaring: number;
  venting: number;
  fugitive: number;
  refrigerants: number;
  electricity: number;
  scope1: number;
  scope2: number;
  total: number;
}

export interface AnnualGasSplitRow {
  source: string;
  scope: 1 | 2;
  co2T: number;
  ch4T: number;
  n2oT: number;
  co2eT: number;
  sharePct: number;
}

export interface EmissionsCalcResult {
  monthlyRows: MonthlyEmissionRow[];
  annualTotals: MonthlyEmissionRow;
  gasSplit: AnnualGasSplitRow[];
  gasSplitTotals: { co2T: number; ch4T: number; n2oT: number; co2eT: number };
}

export function computeEmissionsCalc(
  rollup: MonthlyRollupResult,
  params: GhgParametersRecord,
): EmissionsCalcResult {
  const derived = computeDerivedFactors(params);
  const f = derived.byKey;

  const monthlyRows: MonthlyEmissionRow[] = rollup.months.map((m) => {
    const fuelGas = (m.fuelGasSm3 * f.fuelGasSm3.co2eKgPerUnit) / 1000;
    const diesel = (m.dieselL * f.dieselL.co2eKgPerUnit) / 1000;
    const flaring = (m.gasFlaredSm3 * f.gasFlaredSm3.co2eKgPerUnit) / 1000;
    const venting = (m.gasVentedSm3 * f.gasVentedSm3.co2eKgPerUnit) / 1000;
    const fugitive = (m.fugitiveCh4Kg * f.fugitiveCh4Kg.co2eKgPerUnit) / 1000;
    const refrigerants =
      (m.r134aKg * f.r134aKg.co2eKgPerUnit +
        m.r410aKg * f.r410aKg.co2eKgPerUnit +
        m.r32Kg * f.r32Kg.co2eKgPerUnit) /
      1000;
    const electricity = (m.electricityKwh * f.electricityKwh.co2eKgPerUnit) / 1000;
    const scope1 = fuelGas + diesel + flaring + venting + fugitive + refrigerants;
    const scope2 = electricity;

    return {
      monthIndex: m.monthIndex,
      monthLabel: m.monthLabel,
      fuelGas,
      diesel,
      flaring,
      venting,
      fugitive,
      refrigerants,
      electricity,
      scope1,
      scope2,
      total: scope1 + scope2,
    };
  });

  const annualTotals = monthlyRows.reduce<MonthlyEmissionRow>(
    (acc, r) => ({
      monthIndex: 0,
      monthLabel: 'Annual Total',
      fuelGas: acc.fuelGas + r.fuelGas,
      diesel: acc.diesel + r.diesel,
      flaring: acc.flaring + r.flaring,
      venting: acc.venting + r.venting,
      fugitive: acc.fugitive + r.fugitive,
      refrigerants: acc.refrigerants + r.refrigerants,
      electricity: acc.electricity + r.electricity,
      scope1: acc.scope1 + r.scope1,
      scope2: acc.scope2 + r.scope2,
      total: acc.total + r.total,
    }),
    {
      monthIndex: 0,
      monthLabel: 'Annual Total',
      fuelGas: 0,
      diesel: 0,
      flaring: 0,
      venting: 0,
      fugitive: 0,
      refrigerants: 0,
      electricity: 0,
      scope1: 0,
      scope2: 0,
      total: 0,
    },
  );

  const a = rollup.annual;
  const rawSplit: Array<Omit<AnnualGasSplitRow, 'sharePct'>> = [
    {
      source: 'Fuel gas',
      scope: 1,
      co2T: (a.fuelGasSm3 * f.fuelGasSm3.co2KgPerUnit) / 1000,
      ch4T: (a.fuelGasSm3 * f.fuelGasSm3.ch4KgPerUnit) / 1000,
      n2oT: (a.fuelGasSm3 * f.fuelGasSm3.n2oKgPerUnit) / 1000,
      co2eT: annualTotals.fuelGas,
    },
    {
      source: 'Diesel',
      scope: 1,
      co2T: (a.dieselL * f.dieselL.co2KgPerUnit) / 1000,
      ch4T: (a.dieselL * f.dieselL.ch4KgPerUnit) / 1000,
      n2oT: (a.dieselL * f.dieselL.n2oKgPerUnit) / 1000,
      co2eT: annualTotals.diesel,
    },
    {
      source: 'Flaring',
      scope: 1,
      co2T: (a.gasFlaredSm3 * f.gasFlaredSm3.co2KgPerUnit) / 1000,
      ch4T: (a.gasFlaredSm3 * f.gasFlaredSm3.ch4KgPerUnit) / 1000,
      n2oT: 0,
      co2eT: annualTotals.flaring,
    },
    {
      source: 'Venting',
      scope: 1,
      co2T: 0,
      ch4T: (a.gasVentedSm3 * f.gasVentedSm3.ch4KgPerUnit) / 1000,
      n2oT: 0,
      co2eT: annualTotals.venting,
    },
    {
      source: 'Fugitive methane',
      scope: 1,
      co2T: 0,
      ch4T: a.fugitiveCh4Kg / 1000,
      n2oT: 0,
      co2eT: annualTotals.fugitive,
    },
    {
      source: 'Refrigerants',
      scope: 1,
      co2T: 0,
      ch4T: 0,
      n2oT: 0,
      co2eT: annualTotals.refrigerants,
    },
    {
      source: 'Purchased electricity',
      scope: 2,
      co2T: 0,
      ch4T: 0,
      n2oT: 0,
      co2eT: annualTotals.electricity,
    },
  ];

  const gasSplit: AnnualGasSplitRow[] = rawSplit.map((r) => ({
    ...r,
    sharePct: annualTotals.total > 0 ? (r.co2eT / annualTotals.total) * 100 : 0,
  }));

  const gasSplitTotals = gasSplit.reduce(
    (acc, r) => ({
      co2T: acc.co2T + r.co2T,
      ch4T: acc.ch4T + r.ch4T,
      n2oT: acc.n2oT + r.n2oT,
      co2eT: acc.co2eT + r.co2eT,
    }),
    { co2T: 0, ch4T: 0, n2oT: 0, co2eT: 0 },
  );

  return { monthlyRows, annualTotals, gasSplit, gasSplitTotals };
}

export interface GhgSummaryResult {
  reportingYear: number;
  daysInYear: number;
  activeDays: number;
  completenessPct: number;
  scope1Tco2e: number;
  scope2Tco2e: number;
  totalTco2e: number;
  gridFactorUnset: boolean;
  compositionValid: boolean;
  compositionSum: number;
  kgCo2ePerBoe: number | null;
  tCo2ePer1000Bbl: number | null;
  kgCo2ePerManhour: number | null;
  monthlyTrend: Array<{
    month: string;
    scope1: number;
    scope2: number;
    total: number;
  }>;
  sourceShares: Array<{
    name: string;
    value: number;
    sharePct: number;
    scope: 1 | 2;
    color: string;
  }>;
  gasSplit: AnnualGasSplitRow[];
  gasSplitTotals: { co2T: number; ch4T: number; n2oT: number; co2eT: number };
  derived: DerivedFactorsResult;
  rollup: MonthlyRollupResult;
  calc: EmissionsCalcResult;
}

const SOURCE_COLORS: Record<string, string> = {
  'Fuel gas': '#0B192C',
  Diesel: '#0284C7',
  Flaring: '#EA580C',
  Venting: '#F59E0B',
  'Fugitive methane': '#8B5CF6',
  Refrigerants: '#0D9488',
  'Purchased electricity': '#10B981',
};

export function computeGhgSummary(
  logs: GhgDailyLogRecord[],
  params: GhgParametersRecord,
  denominators: GhgDenominatorsRecord,
): GhgSummaryResult {
  const reportingYear = params.reportingYear || 2027;
  const daysInYear = isLeapYear(reportingYear) ? 366 : 365;
  const derived = computeDerivedFactors(params);
  const dailyRows = computeDailyTotals(logs, params).filter((r) => r.year === reportingYear);
  const activeDaySet = new Set(dailyRows.filter((r) => r.dailyTco2e > 0).map((r) => r.date));
  const activeDays = activeDaySet.size;

  const rollup = computeMonthlyRollup(logs, reportingYear);
  const calc = computeEmissionsCalc(rollup, params);

  const scope1Tco2e = calc.annualTotals.scope1;
  const scope2Tco2e = calc.annualTotals.scope2;
  const totalTco2e = calc.annualTotals.total;

  const throughput = Number(denominators.throughputBbl) || 0;
  const manhours = Number(denominators.manhoursWorked) || 0;

  return {
    reportingYear,
    daysInYear,
    activeDays,
    completenessPct: daysInYear > 0 ? (activeDays / daysInYear) * 100 : 0,
    scope1Tco2e,
    scope2Tco2e,
    totalTco2e,
    gridFactorUnset: derived.gridFactorUnset,
    compositionValid: derived.compositionValid,
    compositionSum: derived.compositionSum,
    kgCo2ePerBoe: throughput > 0 ? (totalTco2e * 1000) / throughput : null,
    tCo2ePer1000Bbl: throughput > 0 ? totalTco2e / (throughput / 1000) : null,
    kgCo2ePerManhour: manhours > 0 ? (totalTco2e * 1000) / manhours : null,
    monthlyTrend: calc.monthlyRows.map((m) => ({
      month: m.monthLabel,
      scope1: Number(m.scope1.toFixed(2)),
      scope2: Number(m.scope2.toFixed(2)),
      total: Number(m.total.toFixed(2)),
    })),
    sourceShares: calc.gasSplit.map((g) => ({
      name: g.source,
      value: Number(g.co2eT.toFixed(2)),
      sharePct: g.sharePct,
      scope: g.scope,
      color: SOURCE_COLORS[g.source] || '#64748B',
    })),
    gasSplit: calc.gasSplit,
    gasSplitTotals: calc.gasSplitTotals,
    derived,
    rollup,
    calc,
  };
}

export function formatNum(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0.00';
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
