import { sql } from "drizzle-orm";
import { db, closeDb } from "./index";

const MIGRATION_STATEMENTS = [
  `DO $$ BEGIN CREATE TYPE employee_status AS ENUM ('active', 'inactive'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE calendar_mode AS ENUM ('ALL_365', 'DAILY_EXCEPT_HOLIDAYS', 'EXCEPT_SUNDAYS_AND_HOLIDAYS'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE rule_type AS ENUM ('weekday', 'date', 'range'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE day_selector AS ENUM ('weekday', 'date', 'range', 'holiday'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE assignment_role AS ENUM ('PRIMARY', 'SHARED', 'BACKUP'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE weekly_off_mode AS ENUM ('FIXED', 'ROTATING', 'FLEXIBLE'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE leave_status AS ENUM ('requested', 'approved', 'rejected', 'cancelled'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE comp_off_status AS ENUM ('earned', 'approved', 'redeemed', 'expired'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE roster_status AS ENUM ('draft', 'published', 'archived'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE version_kind AS ENUM ('generated', 'edited', 'incremental', 'published'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE solver_status AS ENUM ('FEASIBLE', 'PARTIAL', 'INFEASIBLE', 'TIMEOUT'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE entry_state AS ENUM ('WORK', 'WEEKLY_OFF', 'HOLIDAY', 'LEAVE', 'COMP_OFF', 'UNAVAILABLE'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE entry_source AS ENUM ('engine', 'manual'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE coverage_status AS ENUM ('COVERED', 'GAP', 'CLOSED', 'OVERSTAFFED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE conflict_severity AS ENUM ('CRITICAL', 'WARNING', 'SOFT', 'INFO'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE conflict_status AS ENUM ('open', 'acknowledged', 'resolved'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,

  `CREATE TABLE IF NOT EXISTS pods (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    lead_employee_id UUID
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS pods_name_idx ON pods(name);`,

  `CREATE TABLE IF NOT EXISTS employees (
    id UUID PRIMARY KEY,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    pod_id UUID NOT NULL REFERENCES pods(id),
    status employee_status NOT NULL DEFAULT 'active',
    weekly_off_per_week INTEGER NOT NULL DEFAULT 1,
    max_consecutive_days INTEGER NOT NULL DEFAULT 6,
    works_as_lead BOOLEAN NOT NULL DEFAULT false,
    joined_on TEXT NOT NULL,
    left_on TEXT
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS employees_code_idx ON employees(code);`,
  `CREATE INDEX IF NOT EXISTS employees_pod_idx ON employees(pod_id);`,

  `CREATE TABLE IF NOT EXISTS employee_pod_history (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    pod_id UUID NOT NULL REFERENCES pods(id),
    valid_from TEXT NOT NULL,
    valid_to TEXT
  );`,
  `CREATE INDEX IF NOT EXISTS emp_pod_hist_emp_idx ON employee_pod_history(employee_id, valid_from);`,

  `CREATE TABLE IF NOT EXISTS brands (
    id UUID PRIMARY KEY,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    pod_id UUID NOT NULL REFERENCES pods(id),
    active BOOLEAN NOT NULL DEFAULT true
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS brands_code_idx ON brands(code);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS brands_name_idx ON brands(name);`,

  `CREATE TABLE IF NOT EXISTS processes (
    id UUID PRIMARY KEY,
    code TEXT NOT NULL,
    name TEXT NOT NULL
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS processes_code_idx ON processes(code);`,

  `CREATE TABLE IF NOT EXISTS brand_processes (
    id UUID PRIMARY KEY,
    brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    process_id UUID NOT NULL REFERENCES processes(id),
    calendar_mode calendar_mode NOT NULL,
    shift_start TEXT NOT NULL DEFAULT '09:00',
    shift_end TEXT NOT NULL DEFAULT '18:00',
    shift_group_id TEXT NOT NULL DEFAULT 'GENERAL',
    default_min_staff INTEGER NOT NULL DEFAULT 1,
    valid_from TEXT NOT NULL,
    valid_to TEXT
  );`,
  `CREATE INDEX IF NOT EXISTS bp_brand_proc_idx ON brand_processes(brand_id, process_id, valid_from);`,

  `CREATE TABLE IF NOT EXISTS operating_day_rules (
    id UUID PRIMARY KEY,
    brand_process_id UUID NOT NULL REFERENCES brand_processes(id) ON DELETE CASCADE,
    rule_type rule_type NOT NULL,
    weekday INTEGER,
    date_from TEXT,
    date_to TEXT,
    is_operating BOOLEAN NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS odr_bp_idx ON operating_day_rules(brand_process_id);`,

  `CREATE TABLE IF NOT EXISTS coverage_requirements (
    id UUID PRIMARY KEY,
    brand_process_id UUID NOT NULL REFERENCES brand_processes(id) ON DELETE CASCADE,
    day_selector day_selector NOT NULL,
    weekday INTEGER,
    date_from TEXT,
    date_to TEXT,
    min_staff INTEGER NOT NULL,
    valid_from TEXT NOT NULL,
    valid_to TEXT
  );`,
  `CREATE INDEX IF NOT EXISTS cov_req_bp_idx ON coverage_requirements(brand_process_id);`,

  `CREATE TABLE IF NOT EXISTS assignments (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    brand_process_id UUID NOT NULL REFERENCES brand_processes(id) ON DELETE CASCADE,
    role assignment_role NOT NULL,
    load_units DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    valid_from TEXT NOT NULL,
    valid_to TEXT
  );`,
  `CREATE INDEX IF NOT EXISTS assignments_bp_idx ON assignments(brand_process_id, valid_from);`,
  `CREATE INDEX IF NOT EXISTS assignments_emp_idx ON assignments(employee_id, valid_from);`,

  `CREATE TABLE IF NOT EXISTS holidays (
    id UUID PRIMARY KEY,
    date TEXT NOT NULL,
    name TEXT NOT NULL,
    scope_brand_id UUID REFERENCES brands(id) ON DELETE CASCADE
  );`,
  `CREATE INDEX IF NOT EXISTS holidays_date_idx ON holidays(date);`,
  `DELETE FROM holidays a USING holidays b
   WHERE a.ctid > b.ctid
     AND a.date = b.date
     AND COALESCE(a.scope_brand_id, '00000000-0000-0000-0000-000000000000'::uuid)
       = COALESCE(b.scope_brand_id, '00000000-0000-0000-0000-000000000000'::uuid);`,
  `CREATE UNIQUE INDEX IF NOT EXISTS holidays_date_scope_uidx
   ON holidays (date, COALESCE(scope_brand_id, '00000000-0000-0000-0000-000000000000'::uuid));`,

  `CREATE TABLE IF NOT EXISTS availability_rules (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    weekday INTEGER NOT NULL,
    available BOOLEAN NOT NULL,
    valid_from TEXT NOT NULL,
    valid_to TEXT
  );`,
  `CREATE INDEX IF NOT EXISTS avail_emp_idx ON availability_rules(employee_id);`,

  `CREATE TABLE IF NOT EXISTS weekly_off_rules (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    mode weekly_off_mode NOT NULL DEFAULT 'ROTATING',
    fixed_weekday INTEGER,
    preferred_weekdays JSONB NOT NULL DEFAULT '[]'::jsonb
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS wo_rule_emp_idx ON weekly_off_rules(employee_id);`,

  `CREATE TABLE IF NOT EXISTS leave_requests (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    date_from TEXT NOT NULL,
    date_to TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'planned',
    status leave_status NOT NULL DEFAULT 'requested',
    reason TEXT
  );`,
  `CREATE INDEX IF NOT EXISTS leave_emp_dates_idx ON leave_requests(employee_id, date_from, date_to);`,

  `CREATE TABLE IF NOT EXISTS comp_offs (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    earned_on TEXT NOT NULL,
    source_roster_entry_id UUID,
    redeem_on TEXT,
    status comp_off_status NOT NULL DEFAULT 'earned'
  );`,
  `CREATE INDEX IF NOT EXISTS comp_off_emp_idx ON comp_offs(employee_id, redeem_on);`,

  `CREATE TABLE IF NOT EXISTS preferences (
    id UUID PRIMARY KEY,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    payload JSONB NOT NULL,
    weight INTEGER NOT NULL DEFAULT 1
  );`,
  `CREATE INDEX IF NOT EXISTS pref_emp_idx ON preferences(employee_id);`,

  `CREATE TABLE IF NOT EXISTS rosters (
    id UUID PRIMARY KEY,
    month TEXT NOT NULL,
    status roster_status NOT NULL DEFAULT 'draft',
    current_version_id UUID
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS rosters_month_idx ON rosters(month);`,

  `CREATE TABLE IF NOT EXISTS roster_versions (
    id UUID PRIMARY KEY,
    roster_id UUID NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
    version_no INTEGER NOT NULL,
    kind version_kind NOT NULL,
    created_by TEXT NOT NULL,
    solver_status solver_status NOT NULL,
    needs_revalidation BOOLEAN NOT NULL DEFAULT false,
    summary_json JSONB NOT NULL,
    parent_version_id UUID,
    created_at TIMESTAMP NOT NULL DEFAULT now()
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS rv_roster_ver_idx ON roster_versions(roster_id, version_no);`,

  `CREATE TABLE IF NOT EXISTS roster_entries (
    id UUID PRIMARY KEY,
    version_id UUID NOT NULL REFERENCES roster_versions(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id),
    date TEXT NOT NULL,
    state entry_state NOT NULL,
    is_locked BOOLEAN NOT NULL DEFAULT false,
    source entry_source NOT NULL DEFAULT 'engine',
    note TEXT
  );`,
  `CREATE UNIQUE INDEX IF NOT EXISTS re_ver_emp_date_idx ON roster_entries(version_id, employee_id, date);`,
  `CREATE INDEX IF NOT EXISTS re_ver_date_idx ON roster_entries(version_id, date);`,
  `CREATE INDEX IF NOT EXISTS re_ver_emp_idx ON roster_entries(version_id, employee_id);`,

  `CREATE TABLE IF NOT EXISTS roster_allocations (
    id UUID PRIMARY KEY,
    entry_id UUID NOT NULL REFERENCES roster_entries(id) ON DELETE CASCADE,
    brand_process_id UUID NOT NULL REFERENCES brand_processes(id),
    brand_name TEXT NOT NULL,
    brand_code TEXT NOT NULL,
    process_code TEXT NOT NULL,
    shift_group_id TEXT NOT NULL,
    shift_start TEXT NOT NULL,
    shift_end TEXT NOT NULL,
    load_units DOUBLE PRECISION NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS ra_entry_idx ON roster_allocations(entry_id);`,

  `CREATE TABLE IF NOT EXISTS coverage_results (
    id UUID PRIMARY KEY,
    version_id UUID NOT NULL REFERENCES roster_versions(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    brand_process_id UUID NOT NULL REFERENCES brand_processes(id),
    required INTEGER NOT NULL,
    actual INTEGER NOT NULL,
    status coverage_status NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS cr_ver_date_idx ON coverage_results(version_id, date);`,

  `CREATE TABLE IF NOT EXISTS conflicts (
    id UUID PRIMARY KEY,
    version_id UUID NOT NULL REFERENCES roster_versions(id) ON DELETE CASCADE,
    code TEXT NOT NULL,
    severity conflict_severity NOT NULL,
    category TEXT NOT NULL,
    date TEXT,
    brand_id UUID,
    process_id UUID,
    employee_id UUID,
    required INTEGER,
    actual INTEGER,
    explanation TEXT NOT NULL,
    suggestion_json JSONB,
    status conflict_status NOT NULL DEFAULT 'open',
    acknowledged_note TEXT
  );`,
  `CREATE INDEX IF NOT EXISTS conf_ver_sev_status_idx ON conflicts(version_id, severity, status);`,

  `CREATE TABLE IF NOT EXISTS change_log (
    id UUID PRIMARY KEY,
    entity TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    before_json JSONB,
    after_json JSONB,
    actor TEXT NOT NULL,
    at TIMESTAMP NOT NULL DEFAULT now()
  );`,

  `CREATE TABLE IF NOT EXISTS approvals (
    id UUID PRIMARY KEY,
    version_id UUID NOT NULL REFERENCES roster_versions(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    actor TEXT NOT NULL,
    decision TEXT NOT NULL,
    note TEXT,
    at TIMESTAMP NOT NULL DEFAULT now()
  );`,
];

export async function runMigrations() {
  await db.transaction(async (tx) => {
    for (const stmt of MIGRATION_STATEMENTS) {
      await tx.execute(sql.raw(stmt));
    }
  });
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      console.log("Migrations applied successfully.");
      await closeDb();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Migration failed:", err);
      await closeDb();
      process.exit(1);
    });
}
