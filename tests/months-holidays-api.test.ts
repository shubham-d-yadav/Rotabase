import fs from "fs";
import path from "path";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import { resetDatabase } from "../db/reset";
import { sql } from "drizzle-orm";
import { closeDb, db, brandProcesses, holidays, employees, brands } from "../db";
import { runMigrations } from "../db/migrate";
import { seedDatabase } from "../db/seed";
import { POST as postHoliday } from "../app/api/holidays/route";
import { generateRoster } from "../engine";
import { loadEngineInput } from "../services/roster-service";
import { getMonthOptions, getDefaultMonth, isValidMonth } from "../lib/months";
import { GET as getCoverage } from "../app/api/brand-processes/[id]/coverage/route";
import { GET as getVersionConflicts } from "../app/api/versions/[vid]/conflicts/route";
import { handleDbError } from "../lib/api-utils";
import * as authMod from "../lib/auth";

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("Task 2 — Dynamic Months & Coverage API", () => {
  beforeAll(async () => {
    await resetDatabase();
    vi.spyOn(authMod, "getSessionUser").mockResolvedValue({
      email: "manager@rotabase.local",
      name: "Operations Manager",
      role: "manager",
      exp: Date.now() + 3600_000,
    });
  });

  afterAll(async () => {
    await closeDb();
  });

  it("Task 2a: generates 2027-02 and 2027-03 with 0 exceptions and 0 CRITICAL conflicts", async () => {
    for (const m of ["2027-02", "2027-03"]) {
      const input = await loadEngineInput(m);
      const out = generateRoster(input);
      const criticals = out.validation.conflicts.filter((c) => c.severity === "CRITICAL");
      expect(criticals).toEqual([]);
    }
  });

  it("Task 2b: source files under app/ and lib/ contain no hardcoded 2026-12 or 2027-01 literals", () => {
    const root = process.cwd();
    const files = [
      ...collectSourceFiles(path.join(root, "app")),
      ...collectSourceFiles(path.join(root, "lib")),
    ];
    const offenders: string[] = [];
    for (const f of files) {
      const txt = fs.readFileSync(f, "utf8");
      if (txt.includes("2026-12") || txt.includes("2027-01")) {
        offenders.push(path.relative(root, f));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("Task 2c: lib/months helpers & coverage API rejects invalid month with 400", async () => {
    expect(isValidMonth("2027-02")).toBe(true);
    expect(isValidMonth("2027-13")).toBe(false);
    expect(getMonthOptions(["2026-12", "2027-01"]).length).toBeGreaterThanOrEqual(3);
    expect(isValidMonth(getDefaultMonth(["2026-12"]))).toBe(true);

    const [bp] = await db.select().from(brandProcesses);
    const req = new NextRequest(
      `http://localhost:3000/api/brand-processes/${bp.id}/coverage?month=2026-13`
    );
    const res = await getCoverage(req, { params: Promise.resolve({ id: bp.id }) });
    expect(res.status).toBe(400);
  });

  it("Task 3: duplicate holiday POST returns 409 HOLIDAY_EXISTS, different dates succeed, and seed is idempotent", async () => {
    const makeReq = (body: unknown) =>
      new NextRequest("http://localhost:3000/api/holidays", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "localhost:3000",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify(body),
      });

    // Different date succeeds
    const res1 = await postHoliday(makeReq({ date: "2027-04-14", name: "Spring Holiday" }));
    expect(res1.status).toBe(201);

    // Duplicate same date + null scope returns 409 HOLIDAY_EXISTS
    const resDup = await postHoliday(makeReq({ date: "2027-04-14", name: "Duplicate Holiday" }));
    expect(resDup.status).toBe(409);
    const dupJson = await resDup.json();
    expect(dupJson.error).toBe("HOLIDAY_EXISTS");

    // Check 2: Same date with two different non-null brand scopes both succeed
    const allBrands = await db.select().from(brands);
    const resScope1 = await postHoliday(
      makeReq({ date: "2027-06-15", name: "Brand 1 Offsite", scopeBrandId: allBrands[0].id })
    );
    expect(resScope1.status).toBe(201);
    const resScope2 = await postHoliday(
      makeReq({ date: "2027-06-15", name: "Brand 2 Offsite", scopeBrandId: allBrands[1].id })
    );
    expect(resScope2.status).toBe(201);

    // Seed idempotency check
    const holBefore = (await db.select().from(holidays)).length;
    const empBefore = (await db.select().from(employees)).length;
    const seedRes = await seedDatabase();
    expect(seedRes).toEqual({ skipped: true, reason: "Database already seeded" });
    expect((await db.select().from(holidays)).length).toBe(holBefore);
    expect((await db.select().from(employees)).length).toBe(empBefore);
  });

  it("Task 4: invalid vid returns 400 INVALID_ID, production hides DB errors, origin check rejects bare POST, and viewer gets 403", async () => {
    // 1. Invalid UUID -> 400 INVALID_ID, unknown UUID -> 404
    const badReq = new NextRequest("http://localhost:3000/api/versions/not-a-uuid/conflicts");
    const badRes = await getVersionConflicts(badReq, { params: Promise.resolve({ vid: "not-a-uuid" }) });
    expect(badRes.status).toBe(400);
    expect((await badRes.json()).error).toBe("INVALID_ID");

    const missingReq = new NextRequest("http://localhost:3000/api/versions/00000000-0000-4000-8000-000000000000/conflicts");
    const missingRes = await getVersionConflicts(missingReq, {
      params: Promise.resolve({ vid: "00000000-0000-4000-8000-000000000000" }),
    });
    expect(missingRes.status).toBe(404);

    // 2. handleDbError in production hides err.message and maps 23503/23505 to 409
    const prevEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    try {
      const prodRes = handleDbError(new Error("sensitive postgres connection string leaked"));
      expect(prodRes.status).toBe(500);
      const prodJson = await prodRes.json();
      expect(prodJson.error).toBe("INTERNAL_ERROR");
      expect(typeof prodJson.requestId).toBe("string");
      expect(JSON.stringify(prodJson)).not.toContain("sensitive");

      expect(handleDbError({ code: "23505" }).status).toBe(409);
      expect(handleDbError({ code: "23503" }).status).toBe(409);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    }

    // 3. Mutation without Origin/Referer/x-requested-with is rejected with 403
    const barePost = new NextRequest("http://localhost:3000/api/holidays", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ date: "2027-05-01", name: "Blocked" }),
    });
    expect((await postHoliday(barePost)).status).toBe(403);

    // 4. Viewer role gets 403 on write route even with valid origin
    vi.spyOn(authMod, "getSessionUser").mockResolvedValueOnce({
      email: "viewer@rotabase.local",
      name: "Read-Only Viewer",
      role: "viewer",
      exp: Date.now() + 3600_000,
    });
    const viewerPost = new NextRequest("http://localhost:3000/api/holidays", {
      method: "POST",
      headers: { "content-type": "application/json", "x-requested-with": "rotabase" },
      body: JSON.stringify({ date: "2027-05-02", name: "Viewer Blocked" }),
    });
    expect((await postHoliday(viewerPost)).status).toBe(403);
  });

  it("Check 3: migration dedupes existing duplicate holidays inside a transaction and is idempotent", async () => {
    await db.execute(sql.raw(`DROP INDEX IF EXISTS holidays_date_scope_uidx;`));
    await db.execute(
      sql.raw(`
        INSERT INTO holidays (id, date, name, scope_brand_id) VALUES
        ('11111111-1111-4111-8111-111111111111', '2027-07-04', 'Earliest Holiday', NULL),
        ('22222222-2222-4222-8222-222222222222', '2027-07-04', 'Duplicate Holiday', NULL);
      `)
    );

    await runMigrations();
    await runMigrations(); // idempotent second run

    const rows = (await db.select().from(holidays)).filter((h) => h.date === "2027-07-04");
    expect(rows.length).toBe(1);
    expect(rows[0].name).toBe("Earliest Holiday");

    const idxRes = await db.execute(
      sql.raw(`SELECT indexname FROM pg_indexes WHERE tablename = 'holidays' AND indexname = 'holidays_date_scope_uidx';`)
    );
    expect(idxRes.rows.length).toBe(1);
  });
});
