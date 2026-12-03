import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const employeeStatusEnum = pgEnum("employee_status", ["active", "inactive"]);
export const calendarModeEnum = pgEnum("calendar_mode", [
  "ALL_365",
  "DAILY_EXCEPT_HOLIDAYS",
  "EXCEPT_SUNDAYS_AND_HOLIDAYS",
]);
export const ruleTypeEnum = pgEnum("rule_type", ["weekday", "date", "range"]);
export const daySelectorEnum = pgEnum("day_selector", [
  "weekday",
  "date",
  "range",
  "holiday",
]);
export const assignmentRoleEnum = pgEnum("assignment_role", [
  "PRIMARY",
  "SHARED",
  "BACKUP",
]);
export const weeklyOffModeEnum = pgEnum("weekly_off_mode", [
  "FIXED",
  "ROTATING",
  "FLEXIBLE",
]);
export const leaveStatusEnum = pgEnum("leave_status", [
  "requested",
  "approved",
  "rejected",
  "cancelled",
]);
export const compOffStatusEnum = pgEnum("comp_off_status", [
  "earned",
  "approved",
  "redeemed",
  "expired",
]);
export const rosterStatusEnum = pgEnum("roster_status", [
  "draft",
  "published",
  "archived",
]);
export const versionKindEnum = pgEnum("version_kind", [
  "generated",
  "edited",
  "incremental",
  "published",
]);
export const solverStatusEnum = pgEnum("solver_status", [
  "FEASIBLE",
  "PARTIAL",
  "INFEASIBLE",
  "TIMEOUT",
]);
export const entryStateEnum = pgEnum("entry_state", [
  "WORK",
  "WEEKLY_OFF",
  "HOLIDAY",
  "LEAVE",
  "COMP_OFF",
  "UNAVAILABLE",
]);
export const entrySourceEnum = pgEnum("entry_source", ["engine", "manual"]);
export const coverageStatusEnum = pgEnum("coverage_status", [
  "COVERED",
  "GAP",
  "CLOSED",
  "OVERSTAFFED",
]);
export const conflictSeverityEnum = pgEnum("conflict_severity", [
  "CRITICAL",
  "WARNING",
  "SOFT",
  "INFO",
]);
export const conflictStatusEnum = pgEnum("conflict_status", [
  "open",
  "acknowledged",
  "resolved",
]);

export const pods = pgTable(
  "pods",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    leadEmployeeId: uuid("lead_employee_id"),
  },
  (t) => [uniqueIndex("pods_name_idx").on(t.name)]
);

export const employees = pgTable(
  "employees",
  {
    id: uuid("id").primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    podId: uuid("pod_id")
      .notNull()
      .references(() => pods.id),
    status: employeeStatusEnum("status").notNull().default("active"),
    weeklyOffPerWeek: integer("weekly_off_per_week").notNull().default(1),
    maxConsecutiveDays: integer("max_consecutive_days").notNull().default(6),
    worksAsLead: boolean("works_as_lead").notNull().default(false),
    joinedOn: text("joined_on").notNull(),
    leftOn: text("left_on"),
  },
  (t) => [
    uniqueIndex("employees_code_idx").on(t.code),
    index("employees_pod_idx").on(t.podId),
  ]
);

export const employeePodHistory = pgTable(
  "employee_pod_history",
  {
    id: uuid("id").primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    podId: uuid("pod_id")
      .notNull()
      .references(() => pods.id),
    validFrom: text("valid_from").notNull(),
    validTo: text("valid_to"),
  },
  (t) => [index("emp_pod_hist_emp_idx").on(t.employeeId, t.validFrom)]
);

export const brands = pgTable(
  "brands",
  {
    id: uuid("id").primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    podId: uuid("pod_id")
      .notNull()
      .references(() => pods.id),
    active: boolean("active").notNull().default(true),
  },
  (t) => [
    uniqueIndex("brands_code_idx").on(t.code),
    uniqueIndex("brands_name_idx").on(t.name),
  ]
);

export const processes = pgTable(
  "processes",
  {
    id: uuid("id").primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
  },
  (t) => [uniqueIndex("processes_code_idx").on(t.code)]
);

export const brandProcesses = pgTable(
  "brand_processes",
  {
    id: uuid("id").primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    processId: uuid("process_id")
      .notNull()
      .references(() => processes.id),
    calendarMode: calendarModeEnum("calendar_mode").notNull(),
    shiftStart: text("shift_start").notNull().default("09:00"),
    shiftEnd: text("shift_end").notNull().default("18:00"),
    shiftGroupId: text("shift_group_id").notNull().default("GENERAL"),
    defaultMinStaff: integer("default_min_staff").notNull().default(1),
    validFrom: text("valid_from").notNull(),
    validTo: text("valid_to"),
  },
  (t) => [index("bp_brand_proc_idx").on(t.brandId, t.processId, t.validFrom)]
);

export const operatingDayRules = pgTable(
  "operating_day_rules",
  {
    id: uuid("id").primaryKey(),
    brandProcessId: uuid("brand_process_id")
      .notNull()
      .references(() => brandProcesses.id, { onDelete: "cascade" }),
    ruleType: ruleTypeEnum("rule_type").notNull(),
    weekday: integer("weekday"),
    dateFrom: text("date_from"),
    dateTo: text("date_to"),
    isOperating: boolean("is_operating").notNull(),
  },
  (t) => [index("odr_bp_idx").on(t.brandProcessId)]
);

export const coverageRequirements = pgTable(
  "coverage_requirements",
  {
    id: uuid("id").primaryKey(),
    brandProcessId: uuid("brand_process_id")
      .notNull()
      .references(() => brandProcesses.id, { onDelete: "cascade" }),
    daySelector: daySelectorEnum("day_selector").notNull(),
    weekday: integer("weekday"),
    dateFrom: text("date_from"),
    dateTo: text("date_to"),
    minStaff: integer("min_staff").notNull(),
    validFrom: text("valid_from").notNull(),
    validTo: text("valid_to"),
  },
  (t) => [index("cov_req_bp_idx").on(t.brandProcessId)]
);

export const assignments = pgTable(
  "assignments",
  {
    id: uuid("id").primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    brandProcessId: uuid("brand_process_id")
      .notNull()
      .references(() => brandProcesses.id, { onDelete: "cascade" }),
    role: assignmentRoleEnum("role").notNull(),
    loadUnits: doublePrecision("load_units").notNull().default(1.0),
    validFrom: text("valid_from").notNull(),
    validTo: text("valid_to"),
  },
  (t) => [
    index("assignments_bp_idx").on(t.brandProcessId, t.validFrom),
    index("assignments_emp_idx").on(t.employeeId, t.validFrom),
  ]
);

export const holidays = pgTable(
  "holidays",
  {
    id: uuid("id").primaryKey(),
    date: text("date").notNull(),
    name: text("name").notNull(),
    scopeBrandId: uuid("scope_brand_id").references(() => brands.id, {
      onDelete: "cascade",
    }),
  },
  (t) => [
    index("holidays_date_idx").on(t.date),
    uniqueIndex("holidays_date_scope_uidx").on(
      t.date,
      sql`COALESCE(${t.scopeBrandId}, '00000000-0000-0000-0000-000000000000'::uuid)`
    ),
  ]
);

export const availabilityRules = pgTable(
  "availability_rules",
  {
    id: uuid("id").primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    weekday: integer("weekday").notNull(),
    available: boolean("available").notNull(),
    validFrom: text("valid_from").notNull(),
    validTo: text("valid_to"),
  },
  (t) => [index("avail_emp_idx").on(t.employeeId)]
);

export const weeklyOffRules = pgTable(
  "weekly_off_rules",
  {
    id: uuid("id").primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    mode: weeklyOffModeEnum("mode").notNull().default("ROTATING"),
    fixedWeekday: integer("fixed_weekday"),
    preferredWeekdays: jsonb("preferred_weekdays").$type<number[]>().notNull().default([]),
  },
  (t) => [uniqueIndex("wo_rule_emp_idx").on(t.employeeId)]
);

export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: uuid("id").primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    dateFrom: text("date_from").notNull(),
    dateTo: text("date_to").notNull(),
    type: text("type").notNull().default("planned"),
    status: leaveStatusEnum("status").notNull().default("requested"),
    reason: text("reason"),
  },
  (t) => [index("leave_emp_dates_idx").on(t.employeeId, t.dateFrom, t.dateTo)]
);

export const compOffs = pgTable(
  "comp_offs",
  {
    id: uuid("id").primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    earnedOn: text("earned_on").notNull(),
    sourceRosterEntryId: uuid("source_roster_entry_id"),
    redeemOn: text("redeem_on"),
    status: compOffStatusEnum("status").notNull().default("earned"),
  },
  (t) => [index("comp_off_emp_idx").on(t.employeeId, t.redeemOn)]
);

export const preferences = pgTable(
  "preferences",
  {
    id: uuid("id").primaryKey(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    weight: integer("weight").notNull().default(1),
  },
  (t) => [index("pref_emp_idx").on(t.employeeId)]
);

export const rosters = pgTable(
  "rosters",
  {
    id: uuid("id").primaryKey(),
    month: text("month").notNull(),
    status: rosterStatusEnum("status").notNull().default("draft"),
    currentVersionId: uuid("current_version_id"),
  },
  (t) => [uniqueIndex("rosters_month_idx").on(t.month)]
);

export const rosterVersions = pgTable(
  "roster_versions",
  {
    id: uuid("id").primaryKey(),
    rosterId: uuid("roster_id")
      .notNull()
      .references(() => rosters.id, { onDelete: "cascade" }),
    versionNo: integer("version_no").notNull(),
    kind: versionKindEnum("kind").notNull(),
    createdBy: text("created_by").notNull(),
    solverStatus: solverStatusEnum("solver_status").notNull(),
    needsRevalidation: boolean("needs_revalidation").notNull().default(false),
    summaryJson: jsonb("summary_json").$type<Record<string, unknown>>().notNull(),
    parentVersionId: uuid("parent_version_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("rv_roster_ver_idx").on(t.rosterId, t.versionNo)]
);

export const rosterEntries = pgTable(
  "roster_entries",
  {
    id: uuid("id").primaryKey(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => rosterVersions.id, { onDelete: "cascade" }),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    date: text("date").notNull(),
    state: entryStateEnum("state").notNull(),
    isLocked: boolean("is_locked").notNull().default(false),
    source: entrySourceEnum("source").notNull().default("engine"),
    note: text("note"),
  },
  (t) => [
    uniqueIndex("re_ver_emp_date_idx").on(t.versionId, t.employeeId, t.date),
    index("re_ver_date_idx").on(t.versionId, t.date),
    index("re_ver_emp_idx").on(t.versionId, t.employeeId),
  ]
);

export const rosterAllocations = pgTable(
  "roster_allocations",
  {
    id: uuid("id").primaryKey(),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => rosterEntries.id, { onDelete: "cascade" }),
    brandProcessId: uuid("brand_process_id")
      .notNull()
      .references(() => brandProcesses.id),
    brandName: text("brand_name").notNull(),
    brandCode: text("brand_code").notNull(),
    processCode: text("process_code").notNull(),
    shiftGroupId: text("shift_group_id").notNull(),
    shiftStart: text("shift_start").notNull(),
    shiftEnd: text("shift_end").notNull(),
    loadUnits: doublePrecision("load_units").notNull(),
  },
  (t) => [index("ra_entry_idx").on(t.entryId)]
);

export const coverageResults = pgTable(
  "coverage_results",
  {
    id: uuid("id").primaryKey(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => rosterVersions.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    brandProcessId: uuid("brand_process_id")
      .notNull()
      .references(() => brandProcesses.id),
    required: integer("required").notNull(),
    actual: integer("actual").notNull(),
    status: coverageStatusEnum("status").notNull(),
  },
  (t) => [index("cr_ver_date_idx").on(t.versionId, t.date)]
);

export const conflicts = pgTable(
  "conflicts",
  {
    id: uuid("id").primaryKey(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => rosterVersions.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    severity: conflictSeverityEnum("severity").notNull(),
    category: text("category").notNull(),
    date: text("date"),
    brandId: uuid("brand_id"),
    processId: uuid("process_id"),
    employeeId: uuid("employee_id"),
    required: integer("required"),
    actual: integer("actual"),
    explanation: text("explanation").notNull(),
    suggestionJson: jsonb("suggestion_json").$type<Record<string, unknown>>(),
    status: conflictStatusEnum("status").notNull().default("open"),
    acknowledgedNote: text("acknowledged_note"),
  },
  (t) => [index("conf_ver_sev_status_idx").on(t.versionId, t.severity, t.status)]
);

export const changeLog = pgTable("change_log", {
  id: uuid("id").primaryKey(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  action: text("action").notNull(),
  beforeJson: jsonb("before_json").$type<Record<string, unknown> | null>(),
  afterJson: jsonb("after_json").$type<Record<string, unknown> | null>(),
  actor: text("actor").notNull(),
  at: timestamp("at").notNull().defaultNow(),
});

export const approvals = pgTable("approvals", {
  id: uuid("id").primaryKey(),
  versionId: uuid("version_id")
    .notNull()
    .references(() => rosterVersions.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  actor: text("actor").notNull(),
  decision: text("decision").notNull(),
  note: text("note"),
  at: timestamp("at").notNull().defaultNow(),
});
