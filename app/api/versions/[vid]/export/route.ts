import { NextRequest, NextResponse } from "next/server";
import { db, employees, pods } from "@/db";
import { apiError, requireUser } from "@/lib/api-utils";
import { loadVersionEntries } from "@/services/roster-service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ vid: string }> }
) {
  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  const { vid } = await context.params;

  const entries = await loadVersionEntries(vid);
  if (entries.length === 0) return apiError(404, "Version not found or empty");

  const [empRows, podRows] = await Promise.all([
    db.select().from(employees),
    db.select().from(pods),
  ]);
  const empMap = new Map(empRows.map((e) => [e.id, e]));
  const podMap = new Map(podRows.map((p) => [p.id, p.name]));

  const lines = ["Date,EmployeeCode,EmployeeName,Pod,State,Locked,Allocations,TotalLoad"];
  for (const e of entries) {
    const emp = empMap.get(e.employeeId);
    const podName = emp ? podMap.get(emp.podId) ?? "" : "";
    const allocStr = e.allocations
      .map((a) => `${a.brandCode}-${a.processCode}(${a.loadUnits})`)
      .join(" | ");
    const totalLoad = e.allocations.reduce((s, a) => s + a.loadUnits, 0).toFixed(2);
    lines.push(
      [
        e.date,
        emp?.code ?? "",
        `"${(emp?.name ?? "").replace(/"/g, '""')}"`,
        `"${podName}"`,
        e.state,
        e.isLocked ? "YES" : "NO",
        `"${allocStr}"`,
        totalLoad,
      ].join(",")
    );
  }

  return new NextResponse(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rotabase-${vid.slice(0, 8)}.csv"`,
    },
  });
}
