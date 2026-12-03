import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import {
  db,
  rosterVersions,
  rosters,
  pods,
  employees,
  brands,
  processes,
  brandProcesses,
  coverageResults,
  conflicts,
} from "@/db";
import { apiError, isValidUuid, requireUser } from "@/lib/api-utils";
import { loadVersionEntries } from "@/services/roster-service";
import { getMonthDates } from "@/engine";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ vid: string; kind: string }> }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { vid, kind } = await context.params;
  if (!isValidUuid(vid)) return apiError(400, "INVALID_ID");
  const ref = new URL(req.url).searchParams.get("ref");

  if (!["company", "pod", "brand", "process", "employee"].includes(kind)) {
    return apiError(400, "Invalid view kind");
  }

  const [version] = await db
    .select()
    .from(rosterVersions)
    .where(eq(rosterVersions.id, vid));
  if (!version) return apiError(404, "Version not found");

  const [roster] = await db.select().from(rosters).where(eq(rosters.id, version.rosterId));
  if (!roster) return apiError(404, "Roster not found");

  const [
    entries,
    covRows,
    confRows,
    podRows,
    empRows,
    brandRows,
    procRows,
    bpRows,
  ] = await Promise.all([
    loadVersionEntries(vid),
    db.select().from(coverageResults).where(eq(coverageResults.versionId, vid)),
    db.select().from(conflicts).where(eq(conflicts.versionId, vid)),
    db.select().from(pods),
    db.select().from(employees),
    db.select().from(brands),
    db.select().from(processes),
    db.select().from(brandProcesses),
  ]);

  const dates = getMonthDates(roster.month);
  const brandMap = new Map(brandRows.map((b) => [b.id, b]));
  const procMap = new Map(procRows.map((p) => [p.id, p]));

  let filteredEmployees = empRows.filter((e) => e.status === "active");
  let filteredBps = bpRows.map((bp) => ({
    ...bp,
    brandCode: brandMap.get(bp.brandId)?.code ?? "",
    brandName: brandMap.get(bp.brandId)?.name ?? "",
    podId: brandMap.get(bp.brandId)?.podId ?? "",
    processCode: procMap.get(bp.processId)?.code ?? "",
    processName: procMap.get(bp.processId)?.name ?? "",
  }));

  if (kind === "pod" && ref) {
    filteredEmployees = filteredEmployees.filter((e) => e.podId === ref);
    filteredBps = filteredBps.filter((bp) => bp.podId === ref);
  } else if (kind === "brand" && ref) {
    filteredBps = filteredBps.filter((bp) => bp.brandId === ref);
    const bpIds = new Set(filteredBps.map((bp) => bp.id));
    const empIdsInBrand = new Set(
      entries
        .filter((e) => e.allocations.some((a) => bpIds.has(a.brandProcessId)))
        .map((e) => e.employeeId)
    );
    filteredEmployees = filteredEmployees.filter((e) => empIdsInBrand.has(e.id));
  } else if (kind === "process" && ref) {
    filteredBps = filteredBps.filter((bp) => bp.processId === ref || bp.processCode === ref);
    const bpIds = new Set(filteredBps.map((bp) => bp.id));
    const empIdsInProc = new Set(
      entries
        .filter((e) => e.allocations.some((a) => bpIds.has(a.brandProcessId)))
        .map((e) => e.employeeId)
    );
    filteredEmployees = filteredEmployees.filter((e) => empIdsInProc.has(e.id));
  } else if (kind === "employee" && ref) {
    filteredEmployees = filteredEmployees.filter((e) => e.id === ref || e.code === ref);
  }

  filteredEmployees.sort((a, b) => a.code.localeCompare(b.code));
  filteredBps.sort((a, b) =>
    `${a.brandCode}-${a.processCode}`.localeCompare(`${b.brandCode}-${b.processCode}`)
  );

  const empIdSet = new Set(filteredEmployees.map((e) => e.id));
  const bpIdSet = new Set(filteredBps.map((bp) => bp.id));

  return NextResponse.json({
    kind,
    ref,
    month: roster.month,
    version,
    dates,
    pods: podRows,
    employees: filteredEmployees,
    brands: brandRows,
    processes: procRows,
    brandProcesses: filteredBps,
    entries: entries.filter((e) => empIdSet.has(e.employeeId)),
    coverageResults: covRows.filter((c) => bpIdSet.has(c.brandProcessId)),
    conflicts: confRows,
  });
}
