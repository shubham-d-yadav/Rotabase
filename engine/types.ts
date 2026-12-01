export type CalendarMode =
  | "ALL_365"
  | "DAILY_EXCEPT_HOLIDAYS"
  | "EXCEPT_SUNDAYS_AND_HOLIDAYS";

export type AssignmentRole = "PRIMARY" | "SHARED" | "BACKUP";
export type WeeklyOffMode = "FIXED" | "ROTATING" | "FLEXIBLE";
export type EntryState =
  | "WORK"
  | "WEEKLY_OFF"
  | "HOLIDAY"
  | "LEAVE"
  | "COMP_OFF"
  | "UNAVAILABLE";
export type SolverStatus = "FEASIBLE" | "PARTIAL" | "INFEASIBLE" | "TIMEOUT";
export type ConflictSeverity = "CRITICAL" | "WARNING" | "SOFT" | "INFO";
export type CoverageStatus = "COVERED" | "GAP" | "CLOSED" | "OVERSTAFFED";

export interface EnginePod {
  id: string;
  name: string;
  leadEmployeeId: string | null;
}

export interface EngineEmployee {
  id: string;
  code: string;
  name: string;
  podId: string;
  status: "active" | "inactive";
  weeklyOffPerWeek: number;
  maxConsecutiveDays: number;
  worksAsLead: boolean;
  joinedOn: string;
  leftOn: string | null;
}

export interface EngineBrand {
  id: string;
  code: string;
  name: string;
  podId: string;
  active: boolean;
}

export interface EngineProcess {
  id: string;
  code: string;
  name: string;
}

export interface EngineBrandProcess {
  id: string;
  brandId: string;
  processId: string;
  brandCode: string;
  brandName: string;
  processCode: string;
  processName: string;
  calendarMode: CalendarMode;
  shiftStart: string;
  shiftEnd: string;
  shiftGroupId: string;
  defaultMinStaff: number;
  validFrom: string;
  validTo: string | null;
}

export interface EngineOperatingDayRule {
  id: string;
  brandProcessId: string;
  ruleType: "weekday" | "date" | "range";
  weekday: number | null;
  dateFrom: string | null;
  dateTo: string | null;
  isOperating: boolean;
}

export interface EngineCoverageRequirement {
  id: string;
  brandProcessId: string;
  daySelector: "weekday" | "date" | "range" | "holiday";
  weekday: number | null;
  dateFrom: string | null;
  dateTo: string | null;
  minStaff: number;
  validFrom: string;
  validTo: string | null;
}

export interface EngineAssignment {
  id: string;
  employeeId: string;
  brandProcessId: string;
  role: AssignmentRole;
  loadUnits: number;
  validFrom: string;
  validTo: string | null;
}

export interface EngineHoliday {
  id: string;
  date: string;
  name: string;
  scopeBrandId: string | null;
}

export interface EngineAvailabilityRule {
  id: string;
  employeeId: string;
  weekday: number;
  available: boolean;
  validFrom: string;
  validTo: string | null;
}

export interface EngineWeeklyOffRule {
  employeeId: string;
  mode: WeeklyOffMode;
  fixedWeekday: number | null;
  preferredWeekdays: number[];
}

export interface EngineLeaveRequest {
  id: string;
  employeeId: string;
  dateFrom: string;
  dateTo: string;
  type: string;
  status: "requested" | "approved" | "rejected" | "cancelled";
}

export interface EngineCompOff {
  id: string;
  employeeId: string;
  earnedOn: string;
  redeemOn: string | null;
  status: "earned" | "approved" | "redeemed" | "expired";
}

export interface EngineInput {
  month: string; // YYYY-MM
  pods: EnginePod[];
  employees: EngineEmployee[];
  brands: EngineBrand[];
  processes: EngineProcess[];
  brandProcesses: EngineBrandProcess[];
  operatingDayRules: EngineOperatingDayRule[];
  coverageRequirements: EngineCoverageRequirement[];
  assignments: EngineAssignment[];
  holidays: EngineHoliday[];
  availabilityRules: EngineAvailabilityRule[];
  weeklyOffRules: EngineWeeklyOffRule[];
  leaveRequests: EngineLeaveRequest[];
  compOffs: EngineCompOff[];
}

export interface RosterAllocationData {
  brandProcessId: string;
  brandName: string;
  brandCode: string;
  processCode: string;
  shiftGroupId: string;
  shiftStart: string;
  shiftEnd: string;
  loadUnits: number;
}

export interface RosterEntryData {
  employeeId: string;
  date: string;
  state: EntryState;
  isLocked: boolean;
  source: "engine" | "manual";
  note?: string | null;
  allocations: RosterAllocationData[];
}

export interface CoverageResultData {
  date: string;
  brandProcessId: string;
  required: number;
  actual: number;
  status: CoverageStatus;
}

export interface ConflictData {
  code: string;
  severity: ConflictSeverity;
  category: string;
  date: string | null;
  brandId: string | null;
  processId: string | null;
  employeeId: string | null;
  required: number | null;
  actual: number | null;
  explanation: string;
  suggestionJson?: Record<string, unknown> | null;
}

export interface ValidationResult {
  solverStatus: SolverStatus;
  coverageResults: CoverageResultData[];
  conflicts: ConflictData[];
  criticalCount: number;
  warningCount: number;
  softCount: number;
  infoCount: number;
}

export interface RosterOutput {
  entries: RosterEntryData[];
  validation: ValidationResult;
  summary: {
    totalEmployees: number;
    totalDays: number;
    coveredSlots: number;
    totalRequiredSlots: number;
    criticalConflicts: number;
    warningConflicts: number;
    softConflicts: number;
    durationMs: number;
  };
}

export interface BackupCandidate {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  role: AssignmentRole;
  loadUnits: number;
  currentDayLoad: number;
  remainingCapacity: number;
  shiftCompatible: boolean;
  feasible: boolean;
  score: number;
  reasons: string[];
  sideEffects: string[];
}

export interface ImpactAffectedItem {
  date: string;
  brandId: string;
  brandCode: string;
  brandName: string;
  processId: string;
  processCode: string;
  brandProcessId: string;
  required: number;
  actualBefore: number;
  actualAfter: number;
  status: "COVERED" | "GAP" | "PARTIAL_GAP";
  reason: string;
}

export interface ImpactProposal {
  id: string;
  title: string;
  description: string;
  changes: Array<{
    employeeId: string;
    date: string;
    brandProcessId: string;
    loadUnits: number;
  }>;
  resultingConflictsCount: number;
  resultingCriticalCount: number;
  residualGaps: string[];
}

export interface ImpactReport {
  trigger: string;
  affected: ImpactAffectedItem[];
  employeesTouched: string[];
  brandsTouched: string[];
  candidatesByGap: Array<{
    date: string;
    brandProcessId: string;
    brandCode: string;
    processCode: string;
    candidates: BackupCandidate[];
  }>;
  proposals: ImpactProposal[];
}
