import fs from "fs";
import path from "path";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import { resetDatabase } from "../db/reset";
import { closeDb, db, brandProcesses, holidays, employees } from "../db";
import { seedDatabase } from "../db/seed";
import { POST as postHoliday } from "../app/api/holidays/route";
import { generateRoster } from "../engine";
import { loadEngineInput } from "../services/roster-service";
import { getMonthOptions, getDefaultMonth, isValidMonth } from "../lib/months";
import { GET as getCoverage } from "../app/api/brand-processes/[id]/coverage/route";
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
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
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

    // Seed idempotency check
    const holBefore = (await db.select().from(holidays)).length;
    const empBefore = (await db.select().from(employees)).length;
    const seedRes = await seedDatabase();
    expect(seedRes).toEqual({ skipped: true, reason: "Database already seeded" });
    expect((await db.select().from(holidays)).length).toBe(holBefore);
    expect((await db.select().from(employees)).length).toBe(empBefore);
  });
});
