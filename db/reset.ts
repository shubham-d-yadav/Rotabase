import { sql } from "drizzle-orm";
import { db, closeDb } from "./index";
import { runMigrations } from "./migrate";
import { seedDatabase } from "./seed";

export async function resetDatabase() {
  const tables = [
    "approvals",
    "change_log",
    "conflicts",
    "coverage_results",
    "roster_allocations",
    "roster_entries",
    "roster_versions",
    "rosters",
    "preferences",
    "comp_offs",
    "leave_requests",
    "weekly_off_rules",
    "availability_rules",
    "holidays",
    "assignments",
    "coverage_requirements",
    "operating_day_rules",
    "brand_processes",
    "processes",
    "brands",
    "employee_pod_history",
    "employees",
    "pods",
  ];

  await runMigrations();
  for (const tbl of tables) {
    await db.execute(sql.raw(`TRUNCATE TABLE ${tbl} CASCADE;`));
  }
  return await seedDatabase();
}

if (require.main === module) {
  resetDatabase()
    .then(async (res) => {
      console.log("Database reset & seeded:", res);
      await closeDb();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Reset failed:", err);
      await closeDb();
      process.exit(1);
    });
}
