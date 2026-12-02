import crypto from "crypto";
import { eq, and, desc, inArray } from "drizzle-orm";
import {
  db,
  pods,
  employees,
  brands,
  processes,
  brandProcesses,
  operatingDayRules,
  coverageRequirements,
  assignments,
  holidays,
  availabilityRules,
  weeklyOffRules,
  leaveRequests,
  compOffs,
  rosters,
  rosterVersions,
  rosterEntries,
  rosterAllocations,
  coverageResults,
  conflicts,
  changeLog,
} from "@/db";
import {
  EngineInput,
  RosterEntryData,
  generateRoster,
  validateRoster,
  analyzeImpact,
  rankBackupsForGap,
  diffRosterEntries,
  ImpactScenario,
} from "@/engine";

export async function logAudit(
  entity: string,
  entityId: string,
  action: string,
  beforeJson: Record<string, unknown> | null,
  afterJson: Record<string, unknown> | null,
  actor: string
) {
  await db.insert(changeLog).values({
    id: crypto.randomUUID(),
    entity,
    entityId,
    action,
    beforeJson,
    afterJson,
    actor,
  });
}

export async function loadEngineInput(month: string): Promise<EngineInput> {
  const [
    podRows,
    empRows,
    brandRows,
    procRows,
    bpRows,
    odrRows,
    covRows,
    asgRows,
    holRows,
    availRows,
    woRows,
    lrRows,
    coRows,
  ] = await Promise.all([
    db.select().from(pods),
    db.select().from(employees),
    db.select().from(brands),
    db.select().from(processes),
    db.select().from(brandProcesses),
    db.select().from(operatingDayRules),
    db.select().from(coverageRequirements),
    db.select().from(assignments),
    db.select().from(holidays),
    db.select().from(availabilityRules),
    db.select().from(weeklyOffRules),
    db.select().from(leaveRequests),
    db.select().from(compOffs),
  ]);

  const brandMap = new Map(brandRows.map((b) => [b.id, b]));
  const procMap = new Map(procRows.map((p) => [p.id, p]));

  return {
    month,
    pods: podRows,
    employees: empRows,
    brands: brandRows,
    processes: procRows,
    brandProcesses: bpRows.map((bp) => ({
      ...bp,
      brandCode: brandMap.get(bp.brandId)?.code ?? "",
      brandName: brandMap.get(bp.brandId)?.name ?? "",
      processCode: procMap.get(bp.processId)?.code ?? "",
      processName: procMap.get(bp.processId)?.name ?? "",
    })),
    operatingDayRules: odrRows,
    coverageRequirements: covRows,
    assignments: asgRows,
    holidays: holRows,
    availabilityRules: availRows,
    weeklyOffRules: woRows,
    leaveRequests: lrRows,
    compOffs: coRows,
  };
}

export async function loadVersionEntries(versionId: string): Promise<RosterEntryData[]> {
  const entryRows = await db
    .select()
    .from(rosterEntries)
    .where(eq(rosterEntries.versionId, versionId));

  if (entryRows.length === 0) return [];
  const entryIds = entryRows.map((e) => e.id);
  const allocRows = await db
    .select()
    .from(rosterAllocations)
    .where(inArray(rosterAllocations.entryId, entryIds));

  const allocMap = new Map<string, typeof allocRows>();
  for (const a of allocRows) {
    if (!allocMap.has(a.entryId)) allocMap.set(a.entryId, []);
    allocMap.get(a.entryId)!.push(a);
  }

  return entryRows.map((e) => ({
    employeeId: e.employeeId,
    date: e.date,
    state: e.state,
    isLocked: e.isLocked,
    source: e.source,
    note: e.note,
    allocations: (allocMap.get(e.id) ?? []).map((a) => ({
      brandProcessId: a.brandProcessId,
      brandName: a.brandName,
      brandCode: a.brandCode,
      processCode: a.processCode,
      shiftGroupId: a.shiftGroupId,
      shiftStart: a.shiftStart,
      shiftEnd: a.shiftEnd,
      loadUnits: a.loadUnits,
    })),
  }));
}

export async function getOrCreateRosterShell(month: string) {
  const existing = await db.select().from(rosters).where(eq(rosters.month, month));
  if (existing.length > 0) return existing[0];
  const id = crypto.randomUUID();
  await db
    .insert(rosters)
    .values({ id, month, status: "draft", currentVersionId: null })
    .onConflictDoNothing({ target: rosters.month });
  const [row] = await db.select().from(rosters).where(eq(rosters.month, month));
  return row;
}

async function persistEntriesAndAllocations(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  targetVersionId: string,
  entries: RosterEntryData[]
) {
  const entryRows: Array<{
    id: string;
    versionId: string;
    employeeId: string;
    date: string;
    state: RosterEntryData["state"];
    isLocked: boolean;
    source: RosterEntryData["source"];
    note: string | null;
  }> = [];
  const allocRows: Array<{
    id: string;
    entryId: string;
    brandProcessId: string;
    brandName: string;
    brandCode: string;
    processCode: string;
    shiftGroupId: string;
    shiftStart: string;
    shiftEnd: string;
    loadUnits: number;
  }> = [];

  for (const ent of entries) {
    const entryId = crypto.randomUUID();
    entryRows.push({
      id: entryId,
      versionId: targetVersionId,
      employeeId: ent.employeeId,
      date: ent.date,
      state: ent.state,
      isLocked: ent.isLocked,
      source: ent.source,
      note: ent.note ?? null,
    });
    for (const a of ent.allocations) {
      allocRows.push({
        id: crypto.randomUUID(),
        entryId,
        brandProcessId: a.brandProcessId,
        brandName: a.brandName,
        brandCode: a.brandCode,
        processCode: a.processCode,
        shiftGroupId: a.shiftGroupId,
        shiftStart: a.shiftStart,
        shiftEnd: a.shiftEnd,
        loadUnits: a.loadUnits,
      });
    }
  }

  const CHUNK = 500;
  for (let i = 0; i < entryRows.length; i += CHUNK) {
    await tx.insert(rosterEntries).values(entryRows.slice(i, i + CHUNK));
  }
  for (let i = 0; i < allocRows.length; i += CHUNK) {
    await tx.insert(rosterAllocations).values(allocRows.slice(i, i + CHUNK));
  }
}

export async function generateAndPersistRoster(params: {
  rosterId: string;
  actor: string;
  mode?: "full" | "incremental";
  baseVersionId?: string;
  affectedEmployeeIds?: string[];
  affectedDates?: string[];
}) {
  const [roster] = await db.select().from(rosters).where(eq(rosters.id, params.rosterId));
  if (!roster) throw new Error("ROSTER_NOT_FOUND");

  const input = await loadEngineInput(roster.month);

  let baseEntries: RosterEntryData[] | undefined;
  if (params.mode === "incremental" && params.baseVersionId) {
    const [baseVer] = await db
      .select()
      .from(rosterVersions)
      .where(eq(rosterVersions.id, params.baseVersionId));
    if (!baseVer) throw new Error("VERSION_NOT_FOUND");
    baseEntries = await loadVersionEntries(params.baseVersionId);
  }

  const output = generateRoster(input, {
    mode: params.mode ?? "full",
    baseEntries,
    affectedEmployeeIds: params.affectedEmployeeIds
      ? new Set(params.affectedEmployeeIds)
      : undefined,
    affectedDates: params.affectedDates ? new Set(params.affectedDates) : undefined,
  });

  const versionId = crypto.randomUUID();
  const diff = baseEntries ? diffRosterEntries(baseEntries, output.entries) : [];
  let nextVersionNo = 1;

  await db.transaction(async (tx) => {
    const existingVersions = await tx
      .select()
      .from(rosterVersions)
      .where(eq(rosterVersions.rosterId, roster.id))
      .orderBy(desc(rosterVersions.versionNo));

    nextVersionNo = (existingVersions[0]?.versionNo ?? 0) + 1;

    await tx.insert(rosterVersions).values({
      id: versionId,
      rosterId: roster.id,
      versionNo: nextVersionNo,
      kind: params.mode === "incremental" ? "incremental" : "generated",
      createdBy: params.actor,
      solverStatus: output.validation.solverStatus,
      needsRevalidation: false,
      summaryJson: {
        ...output.summary,
        diffCount: diff.length,
      },
      parentVersionId: params.baseVersionId ?? existingVersions[0]?.id ?? null,
    });

    await persistEntriesAndAllocations(tx, versionId, output.entries);

    if (output.validation.coverageResults.length > 0) {
      await tx.insert(coverageResults).values(
        output.validation.coverageResults.map((c) => ({
          id: crypto.randomUUID(),
          versionId,
          date: c.date,
          brandProcessId: c.brandProcessId,
          required: c.required,
          actual: c.actual,
          status: c.status,
        }))
      );
    }

    if (output.validation.conflicts.length > 0) {
      await tx.insert(conflicts).values(
        output.validation.conflicts.map((cf) => ({
          id: crypto.randomUUID(),
          versionId,
          code: cf.code,
          severity: cf.severity,
          category: cf.category,
          date: cf.date,
          brandId: cf.brandId,
          processId: cf.processId,
          employeeId: cf.employeeId,
          required: cf.required,
          actual: cf.actual,
          explanation: cf.explanation,
          suggestionJson: cf.suggestionJson ?? null,
          status: "open" as const,
        }))
      );
    }

    await tx
      .update(rosters)
      .set({ currentVersionId: versionId })
      .where(eq(rosters.id, roster.id));
  });

  await logAudit(
    "roster_version",
    versionId,
    params.mode === "incremental" ? "INCREMENTAL_REGENERATE" : "GENERATE",
    null,
    { month: roster.month, versionNo: nextVersionNo, solverStatus: output.validation.solverStatus },
    params.actor
  );

  return {
    versionId,
    versionNo: nextVersionNo,
    solverStatus: output.validation.solverStatus,
    summary: output.summary,
    diff,
    conflicts: output.validation.conflicts,
  };
}

export interface CellEditInput {
  employeeId: string;
  date: string;
  state: RosterEntryData["state"];
  isLocked?: boolean;
  note?: string | null;
  allocations?: Array<{ brandProcessId: string; loadUnits?: number }>;
}

export async function applyOrPreviewEdits(params: {
  versionId: string;
  edits: CellEditInput[];
  actor?: string;
  expectedVersionNo?: number;
  previewOnly: boolean;
}) {
  const [ver] = await db
    .select()
    .from(rosterVersions)
    .where(eq(rosterVersions.id, params.versionId));
  if (!ver) throw new Error("VERSION_NOT_FOUND");

  if (
    !params.previewOnly &&
    params.expectedVersionNo !== undefined &&
    ver.versionNo !== params.expectedVersionNo
  ) {
    throw new Error("VERSION_CONFLICT");
  }

  const [roster] = await db.select().from(rosters).where(eq(rosters.id, ver.rosterId));
  if (!roster) throw new Error("ROSTER_NOT_FOUND");

  const input = await loadEngineInput(roster.month);
  const baseEntries = await loadVersionEntries(ver.id);
  const bpMap = new Map(input.brandProcesses.map((b) => [b.id, b]));

  const beforeVal = validateRoster(input, baseEntries);

  const editedEntries: RosterEntryData[] = baseEntries.map((e) => ({
    ...e,
    allocations: e.allocations.map((a) => ({ ...a })),
  }));

  for (const edit of params.edits) {
    const target = editedEntries.find(
      (e) => e.employeeId === edit.employeeId && e.date === edit.date
    );
    if (!target) continue;
    target.state = edit.state;
    target.isLocked = edit.isLocked ?? true;
    target.source = "manual";
    if (edit.note !== undefined) target.note = edit.note;

    if (edit.state !== "WORK") {
      target.allocations = [];
    } else if (edit.allocations) {
      target.allocations = edit.allocations
        .map((a) => {
          const bp = bpMap.get(a.brandProcessId);
          if (!bp) return null;
          const asg = input.assignments.find(
            (x) => x.employeeId === edit.employeeId && x.brandProcessId === bp.id
          );
          return {
            brandProcessId: bp.id,
            brandName: bp.brandName,
            brandCode: bp.brandCode,
            processCode: bp.processCode,
            shiftGroupId: bp.shiftGroupId,
            shiftStart: bp.shiftStart,
            shiftEnd: bp.shiftEnd,
            loadUnits: a.loadUnits ?? asg?.loadUnits ?? 0.5,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    }
  }

  const afterVal = validateRoster(input, editedEntries);

  const beforeKeys = new Set(
    beforeVal.conflicts.map((c) => `${c.code}::${c.date}::${c.brandId}::${c.employeeId}`)
  );
  const afterKeys = new Set(
    afterVal.conflicts.map((c) => `${c.code}::${c.date}::${c.brandId}::${c.employeeId}`)
  );

  const newConflicts = afterVal.conflicts.filter(
    (c) => !beforeKeys.has(`${c.code}::${c.date}::${c.brandId}::${c.employeeId}`)
  );
  const resolvedConflicts = beforeVal.conflicts.filter(
    (c) => !afterKeys.has(`${c.code}::${c.date}::${c.brandId}::${c.employeeId}`)
  );

  if (params.previewOnly) {
    return {
      solverStatus: afterVal.solverStatus,
      newConflicts,
      resolvedConflicts,
      criticalCount: afterVal.criticalCount,
      warningCount: afterVal.warningCount,
    };
  }

  const newVersionId = crypto.randomUUID();
  let nextVersionNo = 1;

  await db.transaction(async (tx) => {
    const existingVersions = await tx
      .select()
      .from(rosterVersions)
      .where(eq(rosterVersions.rosterId, roster.id))
      .orderBy(desc(rosterVersions.versionNo));

    nextVersionNo = (existingVersions[0]?.versionNo ?? 0) + 1;

    await tx.insert(rosterVersions).values({
      id: newVersionId,
      rosterId: roster.id,
      versionNo: nextVersionNo,
      kind: "edited",
      createdBy: params.actor ?? "manager",
      solverStatus: afterVal.solverStatus,
      needsRevalidation: false,
      summaryJson: {
        criticalConflicts: afterVal.criticalCount,
        warningConflicts: afterVal.warningCount,
        softConflicts: afterVal.softCount,
        editsCount: params.edits.length,
      },
      parentVersionId: ver.id,
    });

    await persistEntriesAndAllocations(tx, newVersionId, editedEntries);

    if (afterVal.coverageResults.length > 0) {
      await tx.insert(coverageResults).values(
        afterVal.coverageResults.map((c) => ({
          id: crypto.randomUUID(),
          versionId: newVersionId,
          date: c.date,
          brandProcessId: c.brandProcessId,
          required: c.required,
          actual: c.actual,
          status: c.status,
        }))
      );
    }

    if (afterVal.conflicts.length > 0) {
      await tx.insert(conflicts).values(
        afterVal.conflicts.map((cf) => ({
          id: crypto.randomUUID(),
          versionId: newVersionId,
          code: cf.code,
          severity: cf.severity,
          category: cf.category,
          date: cf.date,
          brandId: cf.brandId,
          processId: cf.processId,
          employeeId: cf.employeeId,
          required: cf.required,
          actual: cf.actual,
          explanation: cf.explanation,
          suggestionJson: cf.suggestionJson ?? null,
          status: "open" as const,
        }))
      );
    }

    await tx
      .update(rosters)
      .set({ currentVersionId: newVersionId })
      .where(eq(rosters.id, roster.id));
  });

  await logAudit(
    "roster_version",
    newVersionId,
    "MANUAL_EDIT",
    { parentVersionId: ver.id },
    { edits: params.edits, newConflictsCount: newConflicts.length },
    params.actor ?? "manager"
  );

  return {
    versionId: newVersionId,
    versionNo: nextVersionNo,
    solverStatus: afterVal.solverStatus,
    newConflicts,
    resolvedConflicts,
    criticalCount: afterVal.criticalCount,
    warningCount: afterVal.warningCount,
  };
}

export async function revalidateVersion(versionId: string) {
  const [ver] = await db
    .select()
    .from(rosterVersions)
    .where(eq(rosterVersions.id, versionId));
  if (!ver) throw new Error("VERSION_NOT_FOUND");
  const [roster] = await db.select().from(rosters).where(eq(rosters.id, ver.rosterId));
  if (!roster) throw new Error("ROSTER_NOT_FOUND");

  const input = await loadEngineInput(roster.month);
  const entries = await loadVersionEntries(ver.id);
  const val = validateRoster(input, entries);

  await db.transaction(async (tx) => {
    await tx.delete(coverageResults).where(eq(coverageResults.versionId, ver.id));
    await tx.delete(conflicts).where(eq(conflicts.versionId, ver.id));

    if (val.coverageResults.length > 0) {
      await tx.insert(coverageResults).values(
        val.coverageResults.map((c) => ({
          id: crypto.randomUUID(),
          versionId: ver.id,
          date: c.date,
          brandProcessId: c.brandProcessId,
          required: c.required,
          actual: c.actual,
          status: c.status,
        }))
      );
    }

    if (val.conflicts.length > 0) {
      await tx.insert(conflicts).values(
        val.conflicts.map((cf) => ({
          id: crypto.randomUUID(),
          versionId: ver.id,
          code: cf.code,
          severity: cf.severity,
          category: cf.category,
          date: cf.date,
          brandId: cf.brandId,
          processId: cf.processId,
          employeeId: cf.employeeId,
          required: cf.required,
          actual: cf.actual,
          explanation: cf.explanation,
          suggestionJson: cf.suggestionJson ?? null,
          status: "open" as const,
        }))
      );
    }

    await tx
      .update(rosterVersions)
      .set({
        solverStatus: val.solverStatus,
        needsRevalidation: false,
      })
      .where(eq(rosterVersions.id, ver.id));
  });

  return val;
}

export async function publishRosterVersion(versionId: string, actor: string) {
  const val = await revalidateVersion(versionId);
  const criticals = val.conflicts.filter((c) => c.severity === "CRITICAL");
  if (criticals.length > 0) {
    return { published: false as const, criticals };
  }

  const [ver] = await db
    .select()
    .from(rosterVersions)
    .where(eq(rosterVersions.id, versionId));

  await db.transaction(async (tx) => {
    await tx
      .update(rosterVersions)
      .set({ kind: "published" })
      .where(eq(rosterVersions.id, versionId));
    await tx
      .update(rosters)
      .set({ status: "published", currentVersionId: versionId })
      .where(eq(rosters.id, ver.rosterId));
  });

  await logAudit("roster_version", versionId, "PUBLISH", null, { versionId }, actor);
  return { published: true as const, criticals: [] };
}

export async function runImpactAnalysis(
  versionId: string,
  scenario: ImpactScenario
) {
  const [ver] = await db
    .select()
    .from(rosterVersions)
    .where(eq(rosterVersions.id, versionId));
  if (!ver) throw new Error("VERSION_NOT_FOUND");
  const [roster] = await db.select().from(rosters).where(eq(rosters.id, ver.rosterId));
  if (!roster) throw new Error("ROSTER_NOT_FOUND");

  const input = await loadEngineInput(roster.month);
  const entries = await loadVersionEntries(ver.id);
  return analyzeImpact(input, entries, scenario);
}

export async function getBackupCandidatesForDate(
  versionId: string,
  date: string,
  brandProcessId: string
) {
  const [ver] = await db
    .select()
    .from(rosterVersions)
    .where(eq(rosterVersions.id, versionId));
  if (!ver) throw new Error("VERSION_NOT_FOUND");
  const [roster] = await db.select().from(rosters).where(eq(rosters.id, ver.rosterId));
  if (!roster) throw new Error("ROSTER_NOT_FOUND");

  const input = await loadEngineInput(roster.month);
  const entries = await loadVersionEntries(ver.id);
  return rankBackupsForGap(input, entries, date, brandProcessId);
}

export async function markCurrentDraftNeedsRevalidation(month?: string) {
  if (month) {
    const [r] = await db.select().from(rosters).where(eq(rosters.month, month));
    if (r?.currentVersionId) {
      await db
        .update(rosterVersions)
        .set({ needsRevalidation: true })
        .where(and(eq(rosterVersions.id, r.currentVersionId)));
    }
  } else {
    const allRosters = await db.select().from(rosters);
    for (const r of allRosters) {
      if (r.currentVersionId) {
        await db
          .update(rosterVersions)
          .set({ needsRevalidation: true })
          .where(eq(rosterVersions.id, r.currentVersionId));
      }
    }
  }
}
