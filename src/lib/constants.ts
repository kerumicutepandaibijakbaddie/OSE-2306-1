import type {
  AppSettings,
  GhgDenominatorsRecord,
  GhgParametersRecord,
  LegalDomain,
  NavModuleId,
  SwRefDataRecord,
  TrainingCode,
} from './types';

export const APP_NAME = 'rumi-ose-hsse.com';
export const PROJECT_TITLE =
  'OSE HSSE FPSO SEPAT INTEGRATED REDEVELOPMENT, OPERATION AND MAINTENANCE';
export const PROJECT_SUBTITLE = 'HSSE Management & Analytics Portal';
export const LEGAL_DOC_REF = 'HSE-REG-0001';
export const LEGAL_DOC_REV = 'Rev 0 · Year 2026';

/**
 * Strict company email domain restriction.
 * Only @oceanstarelite.com accounts are allowed to register or sign in.
 */
export const REQUIRED_COMPANY_DOMAIN = '@oceanstarelite.com';
export const DEFAULT_ALLOWED_DOMAINS: string[] = [REQUIRED_COMPANY_DOMAIN];

/**
 * Pre-configured Admin account (automatically approved as Admin).
 */
export const BOOTSTRAP_ADMIN_EMAILS: string[] = ['khairumi.kasim@oceanstarelite.com'];

export const DOMAIN_ERROR_MESSAGE =
  'Access restricted to @oceanstarelite.com email accounts only.';

export const MODULE_ROUTES: Record<NavModuleId, string> = {
  overview: '/overview',
  incidents: '/incidents',
  performance: '/performance',
  legal: '/legal',
  moc: '/moc',
  scheduled_waste: '/scheduled-waste',
  leading: '/leading-indicators',
  training: '/training',
  ghg: '/ghg',
  admin: '/admin',
  logs: '/admin/logs',
  trash: '/admin/trash',
};

export function routeToModule(pathname: string): NavModuleId | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const entry = (Object.entries(MODULE_ROUTES) as Array<[NavModuleId, string]>).find(
    ([, route]) => route === clean,
  );
  return entry ? entry[0] : null;
}

export const DEFAULT_SETTINGS: AppSettings = {
  allowedDomains: DEFAULT_ALLOWED_DOMAINS,
  mocOverdueDays: 30,
  swDiversionTargetPct: 30,
  swStorageAlertDays: 90,
  projectName: PROJECT_TITLE,
};

export const DEFAULT_GHG_PARAMETERS: GhgParametersRecord = {
  reportingYear: 2027,
  gwpSet: 'AR5',
  ch4MoleFraction: 0.8,
  c2h6MoleFraction: 0.15,
  c3h8MoleFraction: 0.05,
  molarVolumeSm3PerKmol: 23.645,
  flareEfficiency: 0.98,
  lhvCh4MjPerSm3: 35.8,
  lhvC2h6MjPerSm3: 63.7,
  lhvC3h8MjPerSm3: 91.2,
  dieselDensityKgPerL: 0.8375,
  dieselNcvMjPerKg: 42.6,
  fuelGasEfCo2: 56.1,
  fuelGasEfCh4: 0.001,
  fuelGasEfN2o: 0.0001,
  dieselEfCo2: 74.1,
  dieselEfCh4: 0.003,
  dieselEfN2o: 0.0006,
  gwpR134a: 1430,
  gwpR410a: 2088,
  gwpR32: 677,
  gridFactorKgPerKwh: null,
};

export const DEFAULT_GHG_DENOMINATORS: GhgDenominatorsRecord = {
  reportingYear: 2027,
  throughputBbl: 0,
  manhoursWorked: 0,
};

export const LEGAL_DOMAINS: LegalDomain[] = [
  'HEALTH',
  'SAFETY & SECURITY',
  'ENVIRONMENT',
  'MARINE',
  'AVIATION',
  'OTHER REQUIREMENTS',
  'PETRONAS REQUIREMENTS',
];

export const TRAINING_PACKAGES: Array<{ key: string; label: string; shortLabel: string }> = [
  { key: 'bosiet', label: 'BOSIET / HUET / EBS', shortLabel: 'BOSIET' },
  { key: 'ogsp', label: 'OGSP Safety Passport', shortLabel: 'OGSP' },
  { key: 'ptw', label: 'Permit to Work (PTW)', shortLabel: 'PTW' },
  { key: 'h2s', label: 'H2S Safety Awareness', shortLabel: 'H2S' },
  { key: 'confined', label: 'Confined Space (AESP/AGTS)', shortLabel: 'Confined' },
  { key: 'wah', label: 'Working at Height', shortLabel: 'WAH' },
  { key: 'lifting', label: 'Lifting & Rigging', shortLabel: 'Lifting' },
  { key: 'firstAid', label: 'First Aid & CPR', shortLabel: 'First Aid' },
  { key: 'fireWatch', label: 'Fire Watch & ERT', shortLabel: 'Fire/ERT' },
  { key: 'swHandling', label: 'Scheduled Waste Handling', shortLabel: 'SW / CePSWaM' },
  { key: 'hazop', label: 'Process Safety / HAZOP', shortLabel: 'PSM' },
  { key: 'ddt', label: 'Defensive Driving', shortLabel: 'DDT' },
];

export const TRAINING_CODE_META: Record<
  Exclude<TrainingCode, ''>,
  { label: string; description: string; badgeClass: string }
> = {
  M: {
    label: 'M',
    description: 'Mandatory (as mandated by legislation)',
    badgeClass: 'bg-red-50 text-red-700 border border-red-200',
  },
  C: {
    label: 'C',
    description: 'Compulsory (skill training required)',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  R: {
    label: 'R',
    description: 'Recommended',
    badgeClass: 'bg-sky-50 text-sky-700 border border-sky-200',
  },
  S: {
    label: 'S',
    description: 'Selected (selected individuals)',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
};

export interface LeadingPeriod {
  key: string;
  label: string;
  group: 'baseline_2026' | 'baseline_2027' | 'extended_2028';
  groupLabel: string;
}

export const LEADING_BASELINE_2026: LeadingPeriod[] = [
  { key: '2026-07', label: 'Jul 26', group: 'baseline_2026', groupLabel: 'Baseline 2026' },
  { key: '2026-08', label: 'Aug 26', group: 'baseline_2026', groupLabel: 'Baseline 2026' },
  { key: '2026-09', label: 'Sep 26', group: 'baseline_2026', groupLabel: 'Baseline 2026' },
  { key: '2026-10', label: 'Oct 26', group: 'baseline_2026', groupLabel: 'Baseline 2026' },
  { key: '2026-11', label: 'Nov 26', group: 'baseline_2026', groupLabel: 'Baseline 2026' },
  { key: '2026-12', label: 'Dec 26', group: 'baseline_2026', groupLabel: 'Baseline 2026' },
];

export const LEADING_BASELINE_2027: LeadingPeriod[] = [
  { key: '2027-01', label: 'Jan 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-02', label: 'Feb 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-03', label: 'Mar 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-04', label: 'Apr 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-05', label: 'May 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-06', label: 'Jun 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-07', label: 'Jul 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-08', label: 'Aug 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-09', label: 'Sep 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-10', label: 'Oct 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-11', label: 'Nov 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
  { key: '2027-12', label: 'Dec 27', group: 'baseline_2027', groupLabel: 'Baseline 2027' },
];

export const LEADING_EXTENDED_2028: LeadingPeriod[] = Array.from({ length: 36 }, (_, idx) => {
  const wk = idx + 1;
  return {
    key: `ext-W${String(wk).padStart(2, '0')}`,
    label: `W${wk}`,
    group: 'extended_2028' as const,
    groupLabel: 'Extended 2028 (to 30 Sep 2028)',
  };
});

export const ALL_LEADING_PERIODS: LeadingPeriod[] = [
  ...LEADING_BASELINE_2026,
  ...LEADING_BASELINE_2027,
  ...LEADING_EXTENDED_2028,
];

export const DEFAULT_SW_REF_DATA: SwRefDataRecord[] = [
  {
    swCode: 'SW 102',
    description: 'Waste of lead acid batteries in whole or crushed form',
    typicalSource: 'UPS banks, standby generators, marine vessels',
    hazardClass: 'Corrosive / Toxic',
  },
  {
    swCode: 'SW 103',
    description: 'Waste of batteries containing cadmium and nickel or mercury or lithium',
    typicalSource: 'Portable radios, gas detectors, instrumentation',
    hazardClass: 'Toxic',
  },
  {
    swCode: 'SW 109',
    description: 'Waste containing mercury or its compound (fluorescent tubes)',
    typicalSource: 'Lighting replacements in living quarters & workshops',
    hazardClass: 'Toxic',
  },
  {
    swCode: 'SW 110',
    description: 'Waste from electrical and electronic assemblies (e-waste)',
    typicalSource: 'Obsolete DCS/PLC cards, monitors, telecom gear',
    hazardClass: 'Toxic / Heavy Metals',
  },
  {
    swCode: 'SW 305',
    description: 'Spent lubricating oil',
    typicalSource: 'Turbines, compressors, diesel engines, pumps',
    hazardClass: 'Flammable / Ecotoxic',
  },
  {
    swCode: 'SW 306',
    description: 'Spent hydraulic oil',
    typicalSource: 'Crane systems, BOP control units, hydraulic skids',
    hazardClass: 'Flammable / Ecotoxic',
  },
  {
    swCode: 'SW 307',
    description: 'Spent mineral oil-water emulsion',
    typicalSource: 'Drain water separators, bilge water treatment',
    hazardClass: 'Ecotoxic',
  },
  {
    swCode: 'SW 308',
    description: 'Oil tanker sludges / tank bottom sludge',
    typicalSource: 'Cargo tanks, produced water vessels, separators',
    hazardClass: 'Flammable / Toxic',
  },
  {
    swCode: 'SW 311',
    description: 'Waste of oil or oily sludge',
    typicalSource: 'Maintenance degreasing, sump cleaning, pigging',
    hazardClass: 'Flammable / Ecotoxic',
  },
  {
    swCode: 'SW 404',
    description: 'Pathogenic wastes, clinical wastes and quarantined materials',
    typicalSource: 'Offshore clinic / medic room',
    hazardClass: 'Infectious',
  },
  {
    swCode: 'SW 409',
    description: 'Disposed containers, bags or equipment contaminated with chemicals or SW',
    typicalSource: 'Empty chemical drums, IBC totes, paint tins',
    hazardClass: 'Toxic / Flammable',
  },
  {
    swCode: 'SW 410',
    description: 'Rags, plastics, papers or filters contaminated with scheduled wastes',
    typicalSource: 'Oily rags, PPE, used lube/hydraulic filters',
    hazardClass: 'Flammable / Ecotoxic',
  },
  {
    swCode: 'SW 417',
    description: 'Waste of inks, paints, pigments, lacquer, dye or varnish',
    typicalSource: 'Topside blasting & coating campaigns',
    hazardClass: 'Flammable / Toxic',
  },
  {
    swCode: 'SW 421',
    description: 'A mixture of scheduled wastes',
    typicalSource: 'Segregation upsets / mixed hazardous waste streams',
    hazardClass: 'Hazardous Mixture',
  },
];

export const EXTENSION_NOTES = [
  {
    title: 'Schedule Baseline (Jul 2026 – Dec 2027)',
    body: 'Covers 18 monthly tracking periods from project mobilization (July 2026) through baseline target completion (December 2027).',
  },
  {
    title: 'Extended Execution Horizon (36 Weeks through 30 Sep 2028)',
    body: '36 extended weekly tracking slots (W1–W36) extend monitoring through 30 September 2028 to support offshore hook-up, commissioning, and closeout campaigns.',
  },
  {
    title: 'Overall Achievement Calculation',
    body: 'Summary achievement percentage automatically computes total executed entries against Due to Date / Planned targets across all visible period columns in real time.',
  },
  {
    title: 'Governance & Reporting Cadence',
    body: 'Admin and Staff users update monthly/weekly completion counts directly in the interactive matrix. Revisions sync immediately to Firestore and roll up to the Executive Overview.',
  },
];
