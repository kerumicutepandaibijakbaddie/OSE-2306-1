import type {
  ComputedMocRow,
  ComputedSwRow,
  HsePerformanceRecord,
  IncidentRecord,
  LeadingIndicatorRecord,
  LegalDomain,
  LegalRecord,
  MocRecord,
  SwMovementRecord,
  SwRefDataRecord,
  TrainingRoleRecord,
} from './types';
import { LEGAL_DOMAINS, TRAINING_PACKAGES } from './constants';

const MS_PER_DAY = 86_400_000;

function parseDateSafe(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function diffDays(startStr: string, endDate?: Date): number {
  const start = parseDateSafe(startStr);
  if (!start) return 0;
  const end = endDate ?? new Date();
  const diff = Math.floor((end.getTime() - start.getTime()) / MS_PER_DAY);
  return Math.max(0, diff);
}

export function isSubmissionLate(deadline?: string, submission?: string): boolean {
  const d = parseDateSafe(deadline);
  if (!d) return false;
  if (!submission) return new Date().getTime() > d.getTime();
  const s = parseDateSafe(submission);
  if (!s) return false;
  return s.getTime() > d.getTime();
}

export function computeIncidentSummary(incidents: IncidentRecord[]) {
  const total = incidents.length;
  const psmCount = incidents.filter((i) => i.psmRelated === 'Yes').length;
  const lateCount = incidents.filter((i) => isSubmissionLate(i.deadline, i.submission)).length;
  const companyTotal = incidents.reduce((sum, i) => sum + (Number(i.companyImpacted) || 0), 0);
  const contractorTotal = incidents.reduce((sum, i) => sum + (Number(i.contractorImpacted) || 0), 0);
  const thirdPartyTotal = incidents.reduce((sum, i) => sum + (Number(i.thirdPartyImpacted) || 0), 0);

  return {
    total,
    psmCount,
    nonPsmCount: total - psmCount,
    lateCount,
    companyTotal,
    contractorTotal,
    thirdPartyTotal,
  };
}

export function computePerformanceTotal(company: number, contractor: number): number {
  return (Number(company) || 0) + (Number(contractor) || 0);
}

export function hydratePerformanceRow(row: HsePerformanceRecord): HsePerformanceRecord {
  const hasBoth =
    typeof row.company === 'number' &&
    typeof row.contractor === 'number' &&
    !Number.isNaN(row.company) &&
    !Number.isNaN(row.contractor);
  const total = hasBoth ? row.company + row.contractor : Number(row.total) || 0;
  return { ...row, total };
}

export function computeLegalSummary(records: LegalRecord[]) {
  const total = records.length;
  const compliant = records.filter((r) => r.complianceStatus === 'Compliant').length;
  const partial = records.filter((r) => r.complianceStatus === 'Partially Compliant').length;
  const nonCompliant = records.filter((r) => r.complianceStatus === 'Non-Compliant').length;
  const notApplicable = records.filter((r) => r.complianceStatus === 'Not Applicable').length;
  const pendingReview = records.filter((r) => r.complianceStatus === 'Pending Review').length;

  const applicable = total - notApplicable;
  const score = applicable > 0 ? Math.round(((compliant + partial * 0.5) / applicable) * 100) : 0;

  const byDomain: Array<{
    domain: LegalDomain;
    total: number;
    compliant: number;
    partial: number;
    nonCompliant: number;
    pending: number;
    score: number;
  }> = LEGAL_DOMAINS.map((domain) => {
    const list = records.filter((r) => r.domain === domain);
    const domComp = list.filter((r) => r.complianceStatus === 'Compliant').length;
    const domPart = list.filter((r) => r.complianceStatus === 'Partially Compliant').length;
    const domNon = list.filter((r) => r.complianceStatus === 'Non-Compliant').length;
    const domNA = list.filter((r) => r.complianceStatus === 'Not Applicable').length;
    const domPend = list.filter((r) => r.complianceStatus === 'Pending Review').length;
    const domApp = list.length - domNA;
    const domScore = domApp > 0 ? Math.round(((domComp + domPart * 0.5) / domApp) * 100) : 0;
    return {
      domain,
      total: list.length,
      compliant: domComp,
      partial: domPart,
      nonCompliant: domNon,
      pending: domPend,
      score: domScore,
    };
  });

  return {
    total,
    compliant,
    partial,
    nonCompliant,
    notApplicable,
    pendingReview,
    score,
    byDomain,
  };
}

export function computeMocRows(records: MocRecord[], thresholdDays: number): ComputedMocRow[] {
  const today = new Date();
  return records.map((rec) => {
    const isTerminal = rec.status === 'Closed' || rec.status === 'Rejected';
    const closedDateObj = isTerminal ? parseDateSafe(rec.closedDate) ?? today : today;
    const daysOpen = diffDays(rec.dateRaised, closedDateObj);

    let ageingBucket: ComputedMocRow['ageingBucket'] = '0-30 days';
    if (daysOpen > 90) ageingBucket = '>90 days';
    else if (daysOpen > 60) ageingBucket = '61-90 days';
    else if (daysOpen > 30) ageingBucket = '31-60 days';

    let overdueStatus: ComputedMocRow['overdueStatus'] = '';
    if (!isTerminal) {
      overdueStatus = daysOpen > thresholdDays ? 'OVERDUE' : 'On track';
    }

    return {
      ...rec,
      daysOpen,
      ageingBucket,
      overdueStatus,
      isOpen: !isTerminal,
    };
  });
}

export function computeMocSummary(rows: ComputedMocRow[]) {
  const total = rows.length;
  const openRows = rows.filter((r) => r.isOpen);
  const openCount = openRows.length;
  const overdueCount = openRows.filter((r) => r.overdueStatus === 'OVERDUE').length;
  const overduePct = openCount > 0 ? Math.round((overdueCount / openCount) * 100) : 0;
  const avgAgeOpen =
    openCount > 0
      ? Math.round(openRows.reduce((sum, r) => sum + r.daysOpen, 0) / openCount)
      : 0;
  const approvedAwaiting = rows.filter(
    (r) => r.status === 'Approved - Pending Implementation',
  ).length;
  const closedCount = rows.filter((r) => r.status === 'Closed').length;

  return {
    total,
    openCount,
    overdueCount,
    overduePct,
    avgAgeOpen,
    approvedAwaiting,
    closedCount,
  };
}

export function computeSwRows(
  movements: SwMovementRecord[],
  refData: SwRefDataRecord[],
  storageAlertDays: number,
): ComputedSwRow[] {
  const refMap = new Map<string, SwRefDataRecord>();
  for (const ref of refData) {
    refMap.set(ref.swCode.trim().toUpperCase(), ref);
  }

  return movements
    .slice()
    .sort((a, b) => (a.entryNo || 0) - (b.entryNo || 0))
    .map((m) => {
      const month = m.date ? m.date.slice(0, 7) : '';
      const ref = refMap.get((m.swCode || '').trim().toUpperCase());
      const wasteDescription = ref ? ref.description : 'Unmapped SW Code';
      const qty = Number(m.quantityMt) || 0;
      let balanceEffect = 0;
      if (m.movementType === 'Generation') balanceEffect = qty;
      else if (m.movementType === 'Reduce (Avoided)') balanceEffect = 0;
      else balanceEffect = -qty;

      const daysInStorage = m.movementType === 'Generation' ? diffDays(m.date) : 0;
      const storageAlert = m.movementType === 'Generation' && daysInStorage > storageAlertDays;

      return {
        ...m,
        month,
        wasteDescription,
        balanceEffect,
        daysInStorage,
        storageAlert,
      };
    });
}

export function computeSwSummaryForMonth(
  rows: ComputedSwRow[],
  selectedMonth: string,
  diversionTargetPct: number,
) {
  let openingBalance = 0;
  let generated = 0;
  let reduced = 0;
  let reused = 0;
  let recycled = 0;
  let disposed = 0;

  for (const r of rows) {
    if (!r.month) continue;
    if (r.month < selectedMonth) {
      openingBalance += r.balanceEffect;
    } else if (r.month === selectedMonth) {
      const qty = Number(r.quantityMt) || 0;
      switch (r.movementType) {
        case 'Generation':
          generated += qty;
          break;
        case 'Reduce (Avoided)':
          reduced += qty;
          break;
        case 'Reuse':
          reused += qty;
          break;
        case 'Recycle / Recovery':
          recycled += qty;
          break;
        case 'Disposal':
          disposed += qty;
          break;
      }
    }
  }

  const total3R = reused + recycled;
  const diversionRate = generated > 0 ? Number(((total3R / generated) * 100).toFixed(1)) : 0;
  const closingBalance = openingBalance + generated - reused - recycled - disposed;
  const onTarget = generated > 0 ? diversionRate >= diversionTargetPct : true;

  return {
    openingBalance: Number(openingBalance.toFixed(2)),
    generated: Number(generated.toFixed(2)),
    reduced: Number(reduced.toFixed(2)),
    reused: Number(reused.toFixed(2)),
    recycled: Number(recycled.toFixed(2)),
    total3R: Number(total3R.toFixed(2)),
    diversionRate,
    disposed: Number(disposed.toFixed(2)),
    closingBalance: Number(closingBalance.toFixed(2)),
    onTarget,
    alertCount: rows.filter((r) => r.storageAlert).length,
  };
}

export function computeSwTrendForYear(rows: ComputedSwRow[], year: string) {
  const months = Array.from({ length: 12 }, (_, idx) => `${year}-${String(idx + 1).padStart(2, '0')}`);
  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  let runningBalance = rows
    .filter((r) => r.month && r.month < `${year}-01`)
    .reduce((sum, r) => sum + r.balanceEffect, 0);

  return months.map((month, idx) => {
    const inMonth = rows.filter((r) => r.month === month);
    const generated = inMonth
      .filter((r) => r.movementType === 'Generation')
      .reduce((sum, r) => sum + (Number(r.quantityMt) || 0), 0);
    const diverted3R = inMonth
      .filter((r) => r.movementType === 'Reuse' || r.movementType === 'Recycle / Recovery')
      .reduce((sum, r) => sum + (Number(r.quantityMt) || 0), 0);
    const disposed = inMonth
      .filter((r) => r.movementType === 'Disposal')
      .reduce((sum, r) => sum + (Number(r.quantityMt) || 0), 0);

    runningBalance += generated - diverted3R - disposed;

    return {
      month,
      label: monthLabels[idx],
      generated: Number(generated.toFixed(2)),
      diverted3R: Number(diverted3R.toFixed(2)),
      disposed: Number(disposed.toFixed(2)),
      closingBalance: Number(runningBalance.toFixed(2)),
    };
  });
}

export function computeLeadingSummary(rows: LeadingIndicatorRecord[]) {
  const totalPlanned = rows.reduce((sum, r) => sum + (Number(r.planned) || 0), 0);
  const totalDue = rows.reduce((sum, r) => sum + (Number(r.dueToDate) || 0), 0);
  const totalActual = rows.reduce((sum, r) => {
    const rowActual = Object.values(r.periods || {}).reduce((s, v) => s + (Number(v) || 0), 0);
    return sum + rowActual;
  }, 0);

  const pctVsPlanned = totalPlanned > 0 ? Math.round((totalActual / totalPlanned) * 100) : 0;
  const pctVsDue = totalDue > 0 ? Math.round((totalActual / totalDue) * 100) : 0;

  return { totalPlanned, totalDue, totalActual, pctVsPlanned, pctVsDue };
}

export function computeTrainingSummary(roles: TrainingRoleRecord[]) {
  let codeM = 0;
  let codeC = 0;
  let codeR = 0;
  let codeS = 0;
  let totalHeadcount = 0;
  let totalCompleted = 0;

  const today = new Date();
  const soon = new Date(today.getTime() + 60 * MS_PER_DAY);
  let expiringAlerts = 0;

  for (const r of roles) {
    totalHeadcount += Number(r.headcount) || 0;
    totalCompleted += Number(r.completedCount) || 0;
    for (const pkg of TRAINING_PACKAGES) {
      const code = r.requirements?.[pkg.key];
      if (code === 'M') codeM++;
      else if (code === 'C') codeC++;
      else if (code === 'R') codeR++;
      else if (code === 'S') codeS++;
    }
    const exp = parseDateSafe(r.nearestExpiry);
    if (exp && exp.getTime() <= soon.getTime()) expiringAlerts++;
  }

  const compliancePct =
    totalHeadcount > 0 ? Math.round((totalCompleted / totalHeadcount) * 100) : 0;

  return {
    rolesCount: roles.length,
    codeM,
    codeC,
    codeR,
    codeS,
    totalHeadcount,
    totalCompleted,
    compliancePct,
    expiringAlerts,
  };
}
