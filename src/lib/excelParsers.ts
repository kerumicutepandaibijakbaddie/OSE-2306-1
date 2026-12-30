import * as XLSX from 'xlsx';
import { LEGAL_DOMAINS, TRAINING_PACKAGES } from './constants';
import { computePerformanceTotal } from './calculations';
import type {
  ComplianceStatus,
  GhgDailyLogRecord,
  HsePerformanceRecord,
  IncidentRecord,
  LeadingIndicatorRecord,
  LegalDomain,
  LegalRecord,
  MocChangeType,
  MocRecord,
  MocRiskLevel,
  MocStatus,
  SwMovementRecord,
  SwMovementType,
  TrainingCode,
  TrainingRoleRecord,
} from './types';

function normKey(k: string): string {
  return String(k || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function getCell(row: Record<string, unknown>, candidates: string[]): unknown {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const target = normKey(cand);
    const match = entries.find(([key]) => normKey(key) === target);
    if (match && match[1] !== undefined && match[1] !== null && String(match[1]).trim() !== '') {
      return match[1];
    }
  }
  for (const cand of candidates) {
    const target = normKey(cand);
    const match = entries.find(([key]) => normKey(key).includes(target));
    if (match && match[1] !== undefined && match[1] !== null && String(match[1]).trim() !== '') {
      return match[1];
    }
  }
  return '';
}

function toStr(v: unknown, fallback = ''): string {
  if (v === undefined || v === null) return fallback;
  return String(v).trim() || fallback;
}

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && !Number.isNaN(v)) return v;
  const cleaned = String(v ?? '').replace(/,/g, '').trim();
  if (!cleaned) return fallback;
  const parsed = Number(cleaned);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function toIsoDate(v: unknown): string {
  if (!v) return '';
  if (typeof v === 'number') {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(v);
    if (parsed && parsed.y) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return s;
}

export interface ParsedResult<T> {
  valid: T[];
  skipped: number;
}

export function downloadExcelTemplate(filename: string, sheetName: string, headers: string[], sampleRow: unknown[]) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, sampleRow]);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export const INCIDENT_TEMPLATE_HEADERS = [
  'No',
  'Incident Date',
  'Incident Time',
  'Reference Number',
  'Field/ABV',
  'Location',
  'Location Type',
  'Type of Work',
  'Deadline',
  'Submission',
  'Direct Cause',
  'Direct Cause Sub Category',
  'Activity Involved',
  'Executive Summary',
  'Type of Operation/Phase',
  'Area of Incident',
  'PSM Related',
  'COMPANY',
  'Contractor',
  '3rd Party',
];

export function parseIncidentRows(rows: Record<string, unknown>[]): ParsedResult<IncidentRecord> {
  const valid: IncidentRecord[] = [];
  let skipped = 0;
  rows.forEach((r, idx) => {
    const ref = toStr(getCell(r, ['Reference Number', 'Ref No', 'Ref', 'Incident Ref']));
    const location = toStr(getCell(r, ['Location', 'Site']));
    const date = toIsoDate(getCell(r, ['Incident Date', 'Date']));
    if (!ref && !location && !date) {
      skipped++;
      return;
    }
    const psmRaw = toStr(getCell(r, ['PSM Related', 'PSM'])).toLowerCase();
    const psmRelated: IncidentRecord['psmRelated'] =
      psmRaw === 'yes' || psmRaw === 'y' ? 'Yes' : psmRaw === 'n/a' ? 'N/A' : 'No';

    valid.push({
      no: toNum(getCell(r, ['No', 'No.', 'Entry']), idx + 1),
      incidentDate: date || new Date().toISOString().slice(0, 10),
      incidentTime: toStr(getCell(r, ['Incident Time', 'Time']), '09:00'),
      referenceNumber: ref || `INC-IMP-${idx + 1}`,
      fieldAbv: toStr(getCell(r, ['Field/ABV', 'Field ABV', 'Field'])),
      location: location || 'Unspecified',
      locationType: toStr(getCell(r, ['Location Type'])),
      typeOfWork: toStr(getCell(r, ['Type of Work', 'Work Type'])),
      deadline: toIsoDate(getCell(r, ['Deadline'])),
      submission: toIsoDate(getCell(r, ['Submission', 'Submission Date'])),
      directCause: toStr(getCell(r, ['Direct Cause'])),
      directCauseSubCategory: toStr(getCell(r, ['Direct Cause Sub Category', 'Sub Category'])),
      activityInvolved: toStr(getCell(r, ['Activity Involved', 'Activity'])),
      executiveSummary: toStr(getCell(r, ['Executive Summary', 'Summary'])),
      operationPhase: toStr(getCell(r, ['Type of Operation/Phase', 'Operation Phase', 'Phase'])),
      areaOfIncident: toStr(getCell(r, ['Area of Incident', 'Area'])),
      psmRelated,
      companyImpacted: toNum(getCell(r, ['COMPANY', 'Company Impacted', 'Company'])),
      contractorImpacted: toNum(getCell(r, ['Contractor', 'Contractor Impacted'])),
      thirdPartyImpacted: toNum(getCell(r, ['3rd Party', 'Third Party'])),
      updatedAt: new Date().toISOString(),
    });
  });
  return { valid, skipped };
}

export const PERF_TEMPLATE_HEADERS = [
  'No.',
  'Category',
  'Performance Indicator',
  'Sub-indicator / Measure',
  'Company',
  'Contractor',
  'YTD',
  'Target / Frequency',
  'Source / Basis',
  'KPI Ref No',
];

export function parsePerformanceRows(
  rows: Record<string, unknown>[],
): ParsedResult<HsePerformanceRecord> {
  const valid: HsePerformanceRecord[] = [];
  let skipped = 0;
  rows.forEach((r, idx) => {
    const indicator = toStr(getCell(r, ['Performance Indicator', 'Indicator', 'KPI']));
    if (!indicator) {
      skipped++;
      return;
    }
    const company = toNum(getCell(r, ['Company', 'SMSB']));
    const contractor = toNum(getCell(r, ['Contractor', 'OSEH']));
    const total = computePerformanceTotal(company, contractor);
    valid.push({
      no: toStr(getCell(r, ['No.', 'No']), `${idx + 1}`),
      category: toStr(getCell(r, ['Category']), 'General'),
      indicator,
      subIndicator: toStr(getCell(r, ['Sub-indicator / Measure', 'Sub-indicator', 'Measure'])),
      company,
      contractor,
      total,
      ytd: toNum(getCell(r, ['YTD', 'Cumulative']), total),
      targetFrequency: toStr(getCell(r, ['Target / Frequency', 'Target', 'Frequency'])),
      sourceBasis: toStr(getCell(r, ['Source / Basis', 'Source', 'Basis'])),
      kpiRefNo: toStr(getCell(r, ['KPI Ref No', 'FPSO No'])),
      updatedAt: new Date().toISOString(),
    });
  });
  return { valid, skipped };
}

export const LEGAL_TEMPLATE_HEADERS = [
  'No.',
  'Domain',
  'Legislation Title',
  'Citation',
  'Applicable Section',
  'Agency',
  'Compliance Status',
  'EOC Remarks',
  'Owner',
  'Last Review Date',
  'Next Review Date',
];

export function mapSheetNameToLegalDomain(sheetName: string): LegalDomain | null {
  const upper = sheetName.trim().toUpperCase();
  const exact = LEGAL_DOMAINS.find((d) => d === upper);
  if (exact) return exact;
  if (upper.includes('HEALTH')) return 'HEALTH';
  if (upper.includes('SAFETY') || upper.includes('SECURITY')) return 'SAFETY & SECURITY';
  if (upper.includes('ENV')) return 'ENVIRONMENT';
  if (upper.includes('MARINE')) return 'MARINE';
  if (upper.includes('AVIAT')) return 'AVIATION';
  if (upper.includes('PETRONAS')) return 'PETRONAS REQUIREMENTS';
  if (upper.includes('OTHER')) return 'OTHER REQUIREMENTS';
  return null;
}

export function parseLegalRows(
  rows: Record<string, unknown>[],
  fallbackDomain: LegalDomain = 'SAFETY & SECURITY',
): ParsedResult<LegalRecord> {
  const valid: LegalRecord[] = [];
  let skipped = 0;
  const statuses: ComplianceStatus[] = [
    'Compliant',
    'Partially Compliant',
    'Non-Compliant',
    'Not Applicable',
    'Pending Review',
  ];
  rows.forEach((r, idx) => {
    const title = toStr(getCell(r, ['Legislation Title', 'Legislation', 'Title', 'Act', 'Standard']));
    if (!title) {
      skipped++;
      return;
    }
    const rawDomain = toStr(getCell(r, ['Domain', 'Category']));
    const domain = (rawDomain && mapSheetNameToLegalDomain(rawDomain)) || fallbackDomain;
    const rawStatus = toStr(getCell(r, ['Compliance Status', 'EOC Status', 'Status']), 'Pending Review');
    const matchedStatus =
      statuses.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || 'Pending Review';
    valid.push({
      no: toStr(getCell(r, ['No.', 'No', 'Ref']), `${idx + 1}`),
      domain,
      legislationTitle: title,
      citation: toStr(getCell(r, ['Citation', 'Act No'])),
      applicableSection: toStr(getCell(r, ['Applicable Section', 'Section', 'Clause'])),
      requirementSummary: toStr(getCell(r, ['Requirement Summary', 'Requirement'])),
      agency: toStr(getCell(r, ['Agency', 'Authority'])),
      complianceStatus: matchedStatus,
      eocRemarks: toStr(getCell(r, ['EOC Remarks', 'Remarks', 'Evidence'])),
      owner: toStr(getCell(r, ['Owner', 'PIC'])),
      lastReviewDate: toIsoDate(getCell(r, ['Last Review Date', 'Last Review'])),
      nextReviewDate: toIsoDate(getCell(r, ['Next Review Date', 'Next Review'])),
      updatedAt: new Date().toISOString(),
    });
  });
  return { valid, skipped };
}

export const MOC_TEMPLATE_HEADERS = [
  'MOC Number',
  'Title',
  'Category',
  'Change Type',
  'Area',
  'Initiator',
  'Reviewer',
  'Date Raised',
  'Target Date',
  'Closed Date',
  'Status',
  'Risk Level',
  'Remarks',
];

export function parseMocRows(rows: Record<string, unknown>[]): ParsedResult<MocRecord> {
  const valid: MocRecord[] = [];
  let skipped = 0;
  const statuses: MocStatus[] = [
    'Draft',
    'Under Review',
    'Approved - Pending Implementation',
    'Implementing',
    'Closed',
    'Rejected',
  ];
  const changeTypes: MocChangeType[] = ['Permanent', 'Temporary', 'Emergency'];
  const risks: MocRiskLevel[] = ['Low', 'Medium', 'High', 'Critical'];

  rows.forEach((r, idx) => {
    const title = toStr(getCell(r, ['Title', 'Description', 'MOC Title']));
    const mocNumber = toStr(getCell(r, ['MOC Number', 'MOC No', 'Number', 'Ref']));
    if (!title && !mocNumber) {
      skipped++;
      return;
    }
    const rawType = toStr(getCell(r, ['Change Type', 'Type']), 'Permanent');
    const changeType =
      changeTypes.find((t) => t.toLowerCase() === rawType.toLowerCase()) || 'Permanent';
    const rawStatus = toStr(getCell(r, ['Status']), 'Under Review');
    const status =
      statuses.find((s) => s.toLowerCase() === rawStatus.toLowerCase()) || 'Under Review';
    const rawRisk = toStr(getCell(r, ['Risk Level', 'Risk']), 'Medium');
    const riskLevel =
      risks.find((rk) => rk.toLowerCase() === rawRisk.toLowerCase()) || 'Medium';

    valid.push({
      mocNumber: mocNumber || `MOC-IMP-${idx + 1}`,
      title: title || mocNumber,
      category: toStr(getCell(r, ['Category']), 'Process / Engineering'),
      changeType,
      area: toStr(getCell(r, ['Area', 'Location', 'Facility'])),
      initiator: toStr(getCell(r, ['Initiator', 'Raised By'])),
      reviewer: toStr(getCell(r, ['Reviewer'])),
      dateRaised: toIsoDate(getCell(r, ['Date Raised', 'Raised Date', 'Date'])) || new Date().toISOString().slice(0, 10),
      targetDate: toIsoDate(getCell(r, ['Target Date', 'Due Date'])),
      closedDate: toIsoDate(getCell(r, ['Closed Date', 'Close Date'])),
      status,
      riskLevel,
      remarks: toStr(getCell(r, ['Remarks', 'Notes'])),
      updatedAt: new Date().toISOString(),
    });
  });
  return { valid, skipped };
}

export const SW_TEMPLATE_HEADERS = [
  'Entry No',
  'Date',
  'SW Code',
  'Movement Type',
  'Quantity (MT)',
  'Location',
  'Contractor',
  'e-SWIS Consignment Note',
  'Remarks',
];

export function parseSwRows(rows: Record<string, unknown>[]): ParsedResult<SwMovementRecord> {
  const valid: SwMovementRecord[] = [];
  let skipped = 0;
  const moveTypes: SwMovementType[] = [
    'Generation',
    'Reduce (Avoided)',
    'Reuse',
    'Recycle / Recovery',
    'Disposal',
  ];

  rows.forEach((r, idx) => {
    const swCode = toStr(getCell(r, ['SW Code', 'Code', 'Waste Code']));
    const qty = toNum(getCell(r, ['Quantity (MT)', 'Quantity', 'Qty']), -1);
    if (!swCode || qty < 0) {
      skipped++;
      return;
    }
    const rawMove = toStr(getCell(r, ['Movement Type', 'Movement', 'Type']), 'Generation').toLowerCase();
    let movementType: SwMovementType = 'Generation';
    if (rawMove.includes('reduce') || rawMove.includes('avoid')) movementType = 'Reduce (Avoided)';
    else if (rawMove.includes('reuse')) movementType = 'Reuse';
    else if (rawMove.includes('recycle') || rawMove.includes('recover')) movementType = 'Recycle / Recovery';
    else if (rawMove.includes('dispos')) movementType = 'Disposal';
    else {
      movementType =
        moveTypes.find((m) => m.toLowerCase() === rawMove) || 'Generation';
    }

    valid.push({
      entryNo: toNum(getCell(r, ['Entry No', 'Entry', 'No']), idx + 1),
      date: toIsoDate(getCell(r, ['Date'])) || new Date().toISOString().slice(0, 10),
      swCode: swCode.toUpperCase(),
      movementType,
      quantityMt: qty,
      location: toStr(getCell(r, ['Location', 'Store'])),
      contractor: toStr(getCell(r, ['Contractor', 'Transporter'])),
      consignmentNote: toStr(getCell(r, ['e-SWIS Consignment Note', 'Consignment Note', 'CN'])),
      remarks: toStr(getCell(r, ['Remarks', 'Notes'])),
      updatedAt: new Date().toISOString(),
    });
  });
  return { valid, skipped };
}

export const LEADING_TEMPLATE_HEADERS = [
  'No.',
  'Category',
  'Activity / Programme',
  'Frequency',
  'Planned',
  'Due to Date',
  'Owner',
];

export function parseLeadingRows(
  rows: Record<string, unknown>[],
): ParsedResult<LeadingIndicatorRecord> {
  const valid: LeadingIndicatorRecord[] = [];
  let skipped = 0;
  rows.forEach((r, idx) => {
    const activity = toStr(getCell(r, ['Activity / Programme', 'Activity', 'Programme']));
    if (!activity) {
      skipped++;
      return;
    }
    valid.push({
      no: toStr(getCell(r, ['No.', 'No']), `${idx + 1}`),
      category: toStr(getCell(r, ['Category']), 'General'),
      activity,
      frequencyTarget: toStr(getCell(r, ['Frequency', 'Target']), 'Monthly'),
      planned: toNum(getCell(r, ['Planned', 'Plan']), 0),
      dueToDate: toNum(getCell(r, ['Due to Date', 'Due']), 0),
      periods: {},
      owner: toStr(getCell(r, ['Owner', 'PIC']), 'HSE Manager'),
      updatedAt: new Date().toISOString(),
    });
  });
  return { valid, skipped };
}

export const TRAINING_TEMPLATE_HEADERS = [
  'Role / Position',
  'Department',
  'Company',
  'Headcount',
  'Completed',
  'Nearest Expiry',
  ...TRAINING_PACKAGES.map((p) => p.shortLabel),
];

export function parseTrainingRows(
  rows: Record<string, unknown>[],
): ParsedResult<TrainingRoleRecord> {
  const valid: TrainingRoleRecord[] = [];
  let skipped = 0;
  rows.forEach((r) => {
    const roleTitle = toStr(getCell(r, ['Role / Position', 'Role', 'Position']));
    if (!roleTitle) {
      skipped++;
      return;
    }
    const requirements: Record<string, TrainingCode> = {};
    TRAINING_PACKAGES.forEach((pkg) => {
      const raw = toStr(getCell(r, [pkg.shortLabel, pkg.label, pkg.key])).toUpperCase();
      requirements[pkg.key] = (['M', 'C', 'R', 'S'].includes(raw) ? raw : '') as TrainingCode;
    });
    valid.push({
      roleTitle,
      department: toStr(getCell(r, ['Department', 'Dept']), 'Operations'),
      companyType: toStr(getCell(r, ['Company', 'Company Type']), 'COMPANY'),
      headcount: toNum(getCell(r, ['Headcount', 'Total']), 1),
      completedCount: toNum(getCell(r, ['Completed', 'Compliant']), 0),
      nearestExpiry: toIsoDate(getCell(r, ['Nearest Expiry', 'Expiry'])),
      requirements,
      updatedAt: new Date().toISOString(),
    });
  });
  return { valid, skipped };
}

export const GHG_TEMPLATE_HEADERS = [
  'Date',
  'Fuel gas combusted (Sm³)',
  'Diesel combusted (L)',
  'Gas flared (Sm³)',
  'Gas vented (Sm³)',
  'Fugitive methane (kg CH₄)',
  'R-134a top-up (kg)',
  'R-410A top-up (kg)',
  'R-32 top-up (kg)',
  'Purchased electricity (kWh)',
  'Notes',
];

export function parseGhgRows(rows: Record<string, unknown>[]): ParsedResult<GhgDailyLogRecord> {
  const valid: GhgDailyLogRecord[] = [];
  let skipped = 0;

  rows.forEach((r) => {
    const date = toIsoDate(getCell(r, ['Date', 'Log Date', 'Day Date']));
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      skipped++;
      return;
    }

    const fuelGasSm3 = toNum(getCell(r, ['Fuel gas combusted', 'Fuel gas', 'FuelGas']), 0);
    const dieselL = toNum(getCell(r, ['Diesel combusted', 'Diesel']), 0);
    const gasFlaredSm3 = toNum(getCell(r, ['Gas flared', 'Flaring', 'Flared']), 0);
    const gasVentedSm3 = toNum(getCell(r, ['Gas vented', 'Venting', 'Vented']), 0);
    const fugitiveCh4Kg = toNum(getCell(r, ['Fugitive methane', 'Fugitive CH4', 'Fugitive']), 0);
    const r134aKg = toNum(getCell(r, ['R-134a', 'R134a']), 0);
    const r410aKg = toNum(getCell(r, ['R-410A', 'R410A', 'R410a']), 0);
    const r32Kg = toNum(getCell(r, ['R-32', 'R32']), 0);
    const electricityKwh = toNum(
      getCell(r, ['Purchased electricity', 'Electricity', 'Grid kWh', 'kWh']),
      0,
    );
    const notes = toStr(getCell(r, ['Notes', 'Remarks', 'Comments']));

    valid.push({
      date,
      fuelGasSm3: Math.max(0, fuelGasSm3),
      dieselL: Math.max(0, dieselL),
      gasFlaredSm3: Math.max(0, gasFlaredSm3),
      gasVentedSm3: Math.max(0, gasVentedSm3),
      fugitiveCh4Kg: Math.max(0, fugitiveCh4Kg),
      r134aKg: Math.max(0, r134aKg),
      r410aKg: Math.max(0, r410aKg),
      r32Kg: Math.max(0, r32Kg),
      electricityKwh: Math.max(0, electricityKwh),
      notes,
      updatedAt: new Date().toISOString(),
    });
  });

  return { valid, skipped };
}

