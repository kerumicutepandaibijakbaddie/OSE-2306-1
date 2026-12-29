export type UserRole = 'admin' | 'staff' | 'viewer';
export type UserStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  department?: string;
  jobTitle?: string;
  role: UserRole;
  status: UserStatus;
  createdAt?: string;
  updatedAt?: string;
  approvedBy?: string;
}

export interface AppSettings {
  allowedDomains: string[];
  mocOverdueDays: number;
  swDiversionTargetPct: number;
  swStorageAlertDays: number;
  projectName?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type NavModuleId =
  | 'overview'
  | 'incidents'
  | 'performance'
  | 'legal'
  | 'moc'
  | 'scheduled_waste'
  | 'leading'
  | 'training'
  | 'admin'
  | 'logs'
  | 'trash';

export type ActivityActionType =
  | 'LOGIN'
  | 'LOGOUT'
  | 'CREATE'
  | 'EDIT'
  | 'BULK_UPLOAD'
  | 'DELETE'
  | 'RESTORE'
  | 'PERMANENT_DELETE'
  | 'USER_APPROVED'
  | 'ROLE_CHANGED'
  | 'SETTINGS_UPDATED';

export interface ActivityLogRecord {
  id?: string;
  timestamp: string;
  userEmail: string;
  userName: string;
  role: UserRole;
  actionType: ActivityActionType;
  module: string;
  recordId: string;
  details: string;
}

export interface TrashRecord {
  id?: string;
  originalCollection: string;
  originalId: string;
  moduleLabel: string;
  recordRef: string;
  deletedBy: string;
  deletedByName: string;
  deletedAt: string;
  payload: Record<string, unknown>;
}

export interface IncidentRecord {
  id?: string;
  no: number;
  incidentDate: string;
  incidentTime: string;
  referenceNumber: string;
  fieldAbv: string;
  location: string;
  locationType: string;
  typeOfWork: string;
  deadline: string;
  submission: string;
  directCause: string;
  directCauseSubCategory: string;
  activityInvolved: string;
  executiveSummary: string;
  operationPhase: string;
  areaOfIncident: string;
  psmRelated: 'Yes' | 'No' | 'N/A';
  companyImpacted: number;
  contractorImpacted: number;
  thirdPartyImpacted: number;
  updatedAt?: string;
}

export interface HsePerformanceRecord {
  id?: string;
  no: string;
  category: string;
  indicator: string;
  subIndicator: string;
  company: number;
  contractor: number;
  total: number;
  ytd: number;
  targetFrequency: string;
  sourceBasis: string;
  kpiRefNo?: string;
  reportingPeriod?: string;
  updatedAt?: string;
}

export interface KpiDefinitionRecord {
  id?: string;
  fpsoNo: string;
  category: string;
  indicator: string;
  definition: string;
  targetFrequency: string;
  consolidatedNo: string;
}

export type LegalDomain =
  | 'HEALTH'
  | 'SAFETY & SECURITY'
  | 'ENVIRONMENT'
  | 'MARINE'
  | 'AVIATION'
  | 'OTHER REQUIREMENTS'
  | 'PETRONAS REQUIREMENTS';

export type ComplianceStatus =
  | 'Compliant'
  | 'Partially Compliant'
  | 'Non-Compliant'
  | 'Not Applicable'
  | 'Pending Review';

export interface LegalRecord {
  id?: string;
  no: string;
  domain: LegalDomain;
  legislationTitle: string;
  citation: string;
  applicableSection: string;
  requirementSummary: string;
  agency: string;
  complianceStatus: ComplianceStatus;
  eocRemarks: string;
  owner: string;
  lastReviewDate: string;
  nextReviewDate: string;
  updatedAt?: string;
}

export type MocChangeType = 'Permanent' | 'Temporary' | 'Emergency';
export type MocStatus =
  | 'Draft'
  | 'Under Review'
  | 'Approved - Pending Implementation'
  | 'Implementing'
  | 'Closed'
  | 'Rejected';
export type MocRiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export interface MocRecord {
  id?: string;
  mocNumber: string;
  title: string;
  category: string;
  changeType: MocChangeType;
  area: string;
  initiator: string;
  reviewer: string;
  dateRaised: string;
  targetDate: string;
  closedDate: string;
  status: MocStatus;
  riskLevel: MocRiskLevel;
  remarks: string;
  updatedAt?: string;
}

export type SwMovementType =
  | 'Generation'
  | 'Reduce (Avoided)'
  | 'Reuse'
  | 'Recycle / Recovery'
  | 'Disposal';

export interface SwMovementRecord {
  id?: string;
  entryNo: number;
  date: string;
  swCode: string;
  movementType: SwMovementType;
  quantityMt: number;
  location: string;
  contractor: string;
  consignmentNote: string;
  remarks: string;
  updatedAt?: string;
}

export interface SwRefDataRecord {
  id?: string;
  swCode: string;
  description: string;
  typicalSource: string;
  hazardClass: string;
}

export interface LeadingIndicatorRecord {
  id?: string;
  no: string;
  category: string;
  activity: string;
  frequencyTarget: string;
  planned: number;
  dueToDate: number;
  periods: Record<string, number>;
  owner: string;
  updatedAt?: string;
}

export type TrainingCode = 'M' | 'C' | 'R' | 'S' | '';

export interface TrainingRoleRecord {
  id?: string;
  roleTitle: string;
  department: string;
  companyType: string;
  headcount: number;
  completedCount: number;
  nearestExpiry: string;
  requirements: Record<string, TrainingCode>;
  updatedAt?: string;
}

export interface ComputedMocRow extends MocRecord {
  daysOpen: number;
  ageingBucket: '0-30 days' | '31-60 days' | '61-90 days' | '>90 days';
  overdueStatus: 'OVERDUE' | 'On track' | '';
  isOpen: boolean;
}

export interface ComputedSwRow extends SwMovementRecord {
  month: string;
  wasteDescription: string;
  balanceEffect: number;
  daysInStorage: number;
  storageAlert: boolean;
}
