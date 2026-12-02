import jsPDF from "jspdf";
import autoTable, { CellHookData } from "jspdf-autotable";

export interface PdfAllocation {
  brandCode: string;
  processCode: string;
  loadUnits: number;
}

export interface PdfEntry {
  employeeId: string;
  date: string;
  state: "WORK" | "WEEKLY_OFF" | "HOLIDAY" | "LEAVE" | "COMP_OFF" | "UNAVAILABLE";
  isLocked: boolean;
  allocations: PdfAllocation[];
}

export interface PdfEmployee {
  id: string;
  code: string;
  name: string;
  podId: string;
}

export interface PdfPod {
  id: string;
  name: string;
}

export interface PdfConflict {
  severity: string;
  code: string;
  date: string | null;
  employeeId: string | null;
  explanation: string;
}

export interface PdfCoverageResult {
  date: string;
  required: number;
  actual: number;
  status: string;
}

export interface RosterPdfInput {
  scope: "monthly" | "weekly";
  weekIndex?: number; // 0-based week index when scope === "weekly"
  month: string;
  versionNo: number;
  rosterStatus: string;
  solverStatus: string;
  dates: string[];
  employees: PdfEmployee[];
  pods: PdfPod[];
  entries: PdfEntry[];
  conflicts: PdfConflict[];
  coverageResults: PdfCoverageResult[];
  holidayDates?: Set<string>;
}

const WEEKDAY_2 = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

async function loadLogoDataUrl(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/rotabase-logo.jpg");
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Failed to read logo"));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function getWeekSlices(dates: string[]): Array<{ label: string; dates: string[] }> {
  const weeks: Array<{ label: string; dates: string[] }> = [];
  for (let i = 0; i < dates.length; i += 7) {
    const slice = dates.slice(i, i + 7);
    const first = slice[0].slice(8, 10);
    const last = slice[slice.length - 1].slice(8, 10);
    weeks.push({
      label: `Week ${weeks.length + 1} (${first}-${last})`,
      dates: slice,
    });
  }
  return weeks;
}

export function getRosterWeekOptions(dates: string[]) {
  return getWeekSlices(dates);
}

export async function downloadRosterPdf(input: RosterPdfInput): Promise<string> {
  const isMonthly = input.scope === "monthly";
  const weeks = getWeekSlices(input.dates);
  const activeWeek = !isMonthly
    ? weeks[Math.min(Math.max(input.weekIndex ?? 0, 0), Math.max(weeks.length - 1, 0))]
    : null;
  const targetDates = isMonthly ? input.dates : activeWeek?.dates ?? input.dates.slice(0, 7);

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: isMonthly ? "a3" : "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;

  const logoDataUrl = await loadLogoDataUrl();
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, "JPEG", margin, 10, 12, 12);
  }

  // Brand + Title
  const textX = logoDataUrl ? margin + 15.5 : margin;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(32, 37, 34);
  doc.text("Rotabase", textX, 15.2);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90, 99, 94);
  doc.text("Datastraw Technologies - Workforce Scheduling & Operations", textX, 20.2);

  const reportTitle = isMonthly
    ? `Monthly Operations Roster - ${input.month}`
    : `Weekly Operations Roster - ${input.month} (${activeWeek?.label ?? "Week 1"})`;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(23, 107, 96);
  doc.text(reportTitle, pageWidth - margin, 15, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(90, 99, 94);
  const generatedAt = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
  doc.text(
    `Version v${input.versionNo} | Status: ${input.rosterStatus.toUpperCase()} | Validation: ${input.solverStatus} | Generated: ${generatedAt}`,
    pageWidth - margin,
    20.2,
    { align: "right" }
  );

  // Subtle divider
  doc.setDrawColor(224, 226, 220);
  doc.setLineWidth(0.3);
  doc.line(margin, 25, pageWidth - margin, 25);

  // Compute Summary KPIs
  const reqSlots = input.coverageResults.filter(
    (c) => c.required > 0 && targetDates.includes(c.date)
  );
  const coveredSlots = reqSlots.filter((c) => c.status !== "GAP").length;
  const covPct = reqSlots.length > 0 ? Math.round((coveredSlots / reqSlots.length) * 100) : 100;
  const criticals = input.conflicts.filter(
    (c) => c.severity === "CRITICAL" && (!c.date || targetDates.includes(c.date))
  );
  const leaveDays = input.entries.filter(
    (e) => e.state === "LEAVE" && targetDates.includes(e.date)
  ).length;
  const offDays = input.entries.filter(
    (e) => e.state === "WEEKLY_OFF" && targetDates.includes(e.date)
  ).length;

  const kpis = [
    { label: "Employees", value: `${input.employees.length} Active` },
    { label: "Coverage Rate", value: `${coveredSlots} / ${reqSlots.length} (${covPct}%)` },
    { label: "Critical Conflicts", value: `${criticals.length}` },
    { label: "Leaves & Weekly Offs", value: `${leaveDays} leaves | ${offDays} offs` },
  ];

  const kpiGap = 4;
  const kpiWidth = (pageWidth - margin * 2 - kpiGap * 3) / 4;
  kpis.forEach((k, idx) => {
    const kx = margin + idx * (kpiWidth + kpiGap);
    doc.setFillColor(247, 247, 244);
    doc.setDrawColor(224, 226, 220);
    doc.roundedRect(kx, 28, kpiWidth, 13, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(90, 99, 94);
    doc.text(k.label.toUpperCase(), kx + 3, 32.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(
      k.label === "Critical Conflicts" && criticals.length > 0 ? 184 : 32,
      k.label === "Critical Conflicts" && criticals.length > 0 ? 50 : 37,
      k.label === "Critical Conflicts" && criticals.length > 0 ? 39 : 34
    );
    doc.text(k.value, kx + 3, 38.5);
  });

  // Legend line
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(90, 99, 94);
  doc.text(
    "Legend:  • Work   |   W Weekly Off   |   H Holiday   |   HW Holiday Work   |   L Leave   |   C Comp-Off   |   G Coverage Gap",
    margin,
    46.5
  );

  // Build lookup maps
  const podMap = new Map(input.pods.map((p) => [p.id, p.name]));
  const entryMap = new Map(input.entries.map((e) => [`${e.employeeId}::${e.date}`, e]));
  const gapSet = new Set(
    input.conflicts
      .filter((c) => c.severity === "CRITICAL" && c.date && c.employeeId)
      .map((c) => `${c.employeeId}::${c.date}`)
  );

  const sortedEmps = [...input.employees].sort((a, b) => a.code.localeCompare(b.code));

  if (isMonthly) {
    const head = [
      [
        "Code",
        "Employee",
        "Pod",
        ...targetDates.map((d) => {
          const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
          return `${d.slice(8, 10)}\n${WEEKDAY_2[wd]}`;
        }),
        "Work",
        "Off",
      ],
    ];

    const body = sortedEmps.map((emp) => {
      let workCount = 0;
      let offCount = 0;
      const cells = targetDates.map((d) => {
        const ent = entryMap.get(`${emp.id}::${d}`);
        const isGap = gapSet.has(`${emp.id}::${d}`);
        if (isGap) {
          offCount++;
          return "G";
        }
        const st = ent?.state ?? "UNAVAILABLE";
        if (st === "WORK") {
          workCount++;
          return input.holidayDates?.has(d) ? "HW" : "•";
        }
        if (st === "WEEKLY_OFF") {
          offCount++;
          return "W";
        }
        if (st === "HOLIDAY") return "H";
        if (st === "LEAVE") return "L";
        if (st === "COMP_OFF") return "C";
        return "-";
      });
      return [
        emp.code,
        emp.name,
        (podMap.get(emp.podId) ?? "").replace(" Pod", ""),
        ...cells,
        String(workCount),
        String(offCount),
      ];
    });

    autoTable(doc, {
      startY: 50,
      head,
      body,
      theme: "grid",
      margin: { left: margin, right: margin, bottom: 14 },
      styles: {
        font: "helvetica",
        fontSize: 7,
        cellPadding: 1.2,
        textColor: [32, 37, 34],
        lineColor: [224, 226, 220],
        lineWidth: 0.2,
        valign: "middle",
        halign: "center",
      },
      headStyles: {
        fillColor: [23, 107, 96],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7,
      },
      columnStyles: {
        0: { cellWidth: 11, halign: "left", fontStyle: "bold" },
        1: { cellWidth: 32, halign: "left" },
        2: { cellWidth: 16, halign: "left" },
      },
      didParseCell: (data: CellHookData) => {
        if (data.section === "body" && data.column.index >= 3 && data.column.index < 3 + targetDates.length) {
          const val = String(data.cell.raw ?? "");
          if (val === "G") {
            data.cell.styles.fillColor = [253, 233, 231];
            data.cell.styles.textColor = [179, 38, 30];
            data.cell.styles.fontStyle = "bold";
          } else if (val === "W") {
            data.cell.styles.fillColor = [236, 238, 241];
            data.cell.styles.textColor = [73, 80, 92];
            data.cell.styles.fontStyle = "bold";
          } else if (val === "H" || val === "HW") {
            data.cell.styles.fillColor = [225, 236, 250];
            data.cell.styles.textColor = [39, 81, 138];
            data.cell.styles.fontStyle = "bold";
          } else if (val === "L") {
            data.cell.styles.fillColor = [255, 240, 207];
            data.cell.styles.textColor = [138, 82, 0];
            data.cell.styles.fontStyle = "bold";
          } else if (val === "C") {
            data.cell.styles.fillColor = [236, 230, 252];
            data.cell.styles.textColor = [90, 59, 179];
            data.cell.styles.fontStyle = "bold";
          } else if (val === "•") {
            data.cell.styles.textColor = [150, 160, 155];
          }
        }
      },
    });
  } else {
    const head = [
      [
        "Code",
        "Employee",
        "Pod",
        ...targetDates.map((d) => {
          const dt = new Date(`${d}T00:00:00Z`);
          const wd = WEEKDAY_2[dt.getUTCDay()];
          return `${wd} ${d.slice(8, 10)}/${d.slice(5, 7)}`;
        }),
        "Work Days",
      ],
    ];

    const body = sortedEmps.map((emp) => {
      let workCount = 0;
      const cells = targetDates.map((d) => {
        const ent = entryMap.get(`${emp.id}::${d}`);
        const isGap = gapSet.has(`${emp.id}::${d}`);
        if (isGap) return "GAP (NO COVER)";
        const st = ent?.state ?? "UNAVAILABLE";
        if (st === "WORK") {
          workCount++;
          const allocs = ent?.allocations ?? [];
          if (allocs.length === 0) return input.holidayDates?.has(d) ? "HW" : "WORK";
          const summary = allocs.map((a) => `${a.brandCode}-${a.processCode}`).join(", ");
          const load = allocs.reduce((s, a) => s + a.loadUnits, 0).toFixed(2);
          return input.holidayDates?.has(d) ? `HW: ${summary} (${load})` : `${summary} (${load})`;
        }
        if (st === "WEEKLY_OFF") return "WEEKLY OFF";
        if (st === "HOLIDAY") return "HOLIDAY";
        if (st === "LEAVE") return "LEAVE";
        if (st === "COMP_OFF") return "COMP-OFF";
        return "UNAVAILABLE";
      });
      return [
        emp.code,
        emp.name,
        (podMap.get(emp.podId) ?? "").replace(" Pod", ""),
        ...cells,
        `${workCount}/${targetDates.length}`,
      ];
    });

    autoTable(doc, {
      startY: 50,
      head,
      body,
      theme: "grid",
      margin: { left: margin, right: margin, bottom: 14 },
      styles: {
        font: "helvetica",
        fontSize: 7.5,
        cellPadding: 1.8,
        textColor: [32, 37, 34],
        lineColor: [224, 226, 220],
        lineWidth: 0.2,
        valign: "middle",
        halign: "left",
      },
      headStyles: {
        fillColor: [23, 107, 96],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7.5,
      },
      columnStyles: {
        0: { cellWidth: 12, fontStyle: "bold" },
        1: { cellWidth: 30 },
        2: { cellWidth: 16 },
      },
      didParseCell: (data: CellHookData) => {
        if (data.section === "body" && data.column.index >= 3 && data.column.index < 3 + targetDates.length) {
          const val = String(data.cell.raw ?? "");
          if (val.startsWith("GAP")) {
            data.cell.styles.fillColor = [253, 233, 231];
            data.cell.styles.textColor = [179, 38, 30];
            data.cell.styles.fontStyle = "bold";
          } else if (val === "WEEKLY OFF") {
            data.cell.styles.fillColor = [242, 243, 245];
            data.cell.styles.textColor = [73, 80, 92];
          } else if (val === "HOLIDAY" || val.startsWith("HW:")) {
            data.cell.styles.fillColor = [225, 236, 250];
            data.cell.styles.textColor = [39, 81, 138];
          } else if (val === "LEAVE") {
            data.cell.styles.fillColor = [255, 240, 207];
            data.cell.styles.textColor = [138, 82, 0];
          } else if (val === "COMP-OFF") {
            data.cell.styles.fillColor = [236, 230, 252];
            data.cell.styles.textColor = [90, 59, 179];
          }
        }
      },
    });
  }

  // Critical Conflicts Section (if any)
  if (criticals.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;
    let startY = finalY + 8;
    if (startY > pageHeight - 35) {
      doc.addPage();
      startY = 16;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(184, 50, 39);
    doc.text(`Open Critical Conflicts (${criticals.length})`, margin, startY);

    autoTable(doc, {
      startY: startY + 3,
      head: [["Date", "Code", "Explanation"]],
      body: criticals.map((c) => [c.date ?? "-", c.code, c.explanation]),
      theme: "grid",
      margin: { left: margin, right: margin, bottom: 14 },
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 2,
        textColor: [32, 37, 34],
        lineColor: [224, 226, 220],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [184, 50, 39],
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      columnStyles: {
        0: { cellWidth: 26 },
        1: { cellWidth: 52, fontStyle: "bold" },
      },
    });
  }

  // Page numbers & official footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(120, 128, 124);
    doc.text(
      "Rotabase - Datastraw Technologies | Official Workforce Operations Schedule",
      margin,
      pageHeight - 6
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 6, {
      align: "right",
    });
  }

  const filename = isMonthly
    ? `rotabase-${input.month}-v${input.versionNo}-monthly.pdf`
    : `rotabase-${input.month}-v${input.versionNo}-week${(input.weekIndex ?? 0) + 1}.pdf`;

  doc.save(filename);
  return filename;
}
