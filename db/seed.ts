import crypto from "crypto";
import {
  db,
  closeDb,
  pods,
  employees,
  employeePodHistory,
  brands,
  processes,
  brandProcesses,
  coverageRequirements,
  assignments,
  holidays,
  weeklyOffRules,
  leaveRequests,
  compOffs,
} from "./index";

function detUuid(key: string): string {
  const hash = crypto.createHash("sha256").update(`rotabase:${key}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export async function seedDatabase() {
  // Idempotent check: if pods already exist, skip
  const existingPods = await db.select().from(pods);
  if (existingPods.length > 0) {
    return { skipped: true, reason: "Database already seeded" };
  }

  const VALID_FROM = "2026-01-01";

  // 1. Pods
  const podDefs = [
    { key: "POD_ALPHA", name: "Alpha Pod", leadCode: "E29" },
    { key: "POD_BETA", name: "Beta Pod", leadCode: "E30" },
    { key: "POD_GAMMA", name: "Gamma Pod", leadCode: "E31" },
    { key: "POD_DELTA", name: "Delta Pod", leadCode: "E32" },
  ];

  for (const p of podDefs) {
    await db.insert(pods).values({
      id: detUuid(p.key),
      name: p.name,
      leadEmployeeId: detUuid(p.leadCode),
    });
  }

  // 2. Processes
  const procDefs = [
    { code: "CS", name: "Customer Support" },
    { code: "ACC", name: "Abandoned Cart Conversions" },
    { code: "RET", name: "Retention" },
    { code: "NDR", name: "Non-Delivery Report Management" },
  ];
  for (const pr of procDefs) {
    await db.insert(processes).values({
      id: detUuid(`PROC_${pr.code}`),
      code: pr.code,
      name: pr.name,
    });
  }

  // 3. Employees (32 total: E01-E24 working, E25-E28 floaters, E29-E32 pod leads)
  const empDefs: Array<{
    code: string;
    name: string;
    pod: string;
    worksAsLead?: boolean;
    preferredOffs?: number[];
  }> = [
    // Alpha (E01-E07 + E25 + E29)
    { code: "E01", name: "Aarav Sharma", pod: "POD_ALPHA", preferredOffs: [1] },
    { code: "E02", name: "Priya Nair", pod: "POD_ALPHA", preferredOffs: [2] },
    { code: "E03", name: "Kabir Verma", pod: "POD_ALPHA", preferredOffs: [0] },
    { code: "E04", name: "Ananya Joshi", pod: "POD_ALPHA", preferredOffs: [0] },
    { code: "E05", name: "Devansh Patel", pod: "POD_ALPHA", preferredOffs: [1] },
    { code: "E06", name: "Ishita Gupta", pod: "POD_ALPHA", preferredOffs: [2] },
    { code: "E07", name: "Raghav Menon", pod: "POD_ALPHA", preferredOffs: [4] },
    // Beta (E08-E14 + E26 + E30)
    { code: "E08", name: "Sneha Kulkarni", pod: "POD_BETA", preferredOffs: [2] },
    { code: "E09", name: "Arjun Malhotra", pod: "POD_BETA", preferredOffs: [3] },
    { code: "E10", name: "Diya Chatterjee", pod: "POD_BETA", preferredOffs: [0] },
    { code: "E11", name: "Vihaan Reddy", pod: "POD_BETA", preferredOffs: [4] },
    { code: "E12", name: "Tanvi Deshmukh", pod: "POD_BETA", preferredOffs: [1] },
    { code: "E13", name: "Karan Kapoor", pod: "POD_BETA", preferredOffs: [0] },
    { code: "E14", name: "Neha Bansal", pod: "POD_BETA", preferredOffs: [4] },
    // Gamma (E15-E22 + E27 + E31)
    { code: "E15", name: "Siddharth Rao", pod: "POD_GAMMA", preferredOffs: [1] },
    { code: "E16", name: "Kavya Iyer", pod: "POD_GAMMA", preferredOffs: [2] },
    { code: "E17", name: "Aditya Sinha", pod: "POD_GAMMA", preferredOffs: [0] },
    { code: "E18", name: "Rhea Bose", pod: "POD_GAMMA", preferredOffs: [3] },
    { code: "E19", name: "Nikhil Jain", pod: "POD_GAMMA", preferredOffs: [4] },
    { code: "E20", name: "Pooja Hegde", pod: "POD_GAMMA", preferredOffs: [5] },
    { code: "E21", name: "Manish Tiwari", pod: "POD_GAMMA", preferredOffs: [2] },
    { code: "E22", name: "Shruti Pillai", pod: "POD_GAMMA", preferredOffs: [3] },
    // Delta (E23-E24 + E28 + E32)
    { code: "E23", name: "Varun Saxena", pod: "POD_DELTA", preferredOffs: [3] },
    { code: "E24", name: "Zoya Mirza", pod: "POD_DELTA", preferredOffs: [0] },
    // Floaters
    { code: "E25", name: "Rohan Bhat (Floater)", pod: "POD_ALPHA", preferredOffs: [5] },
    { code: "E26", name: "Simran Kaur (Floater)", pod: "POD_BETA", preferredOffs: [5] },
    { code: "E27", name: "Tarun Mehta (Floater)", pod: "POD_GAMMA", preferredOffs: [6] },
    { code: "E28", name: "Nisha Verma (Floater)", pod: "POD_DELTA", preferredOffs: [5] },
    // Pod Leads
    { code: "E29", name: "Meera Iyer (Lead)", pod: "POD_ALPHA", worksAsLead: false, preferredOffs: [0] },
    { code: "E30", name: "Rohan Desai (Lead)", pod: "POD_BETA", worksAsLead: false, preferredOffs: [0] },
    { code: "E31", name: "Sana Khan (Lead)", pod: "POD_GAMMA", worksAsLead: false, preferredOffs: [0] },
    { code: "E32", name: "Vikram Rao (Lead)", pod: "POD_DELTA", worksAsLead: false, preferredOffs: [0] },
  ];

  for (const e of empDefs) {
    const empId = detUuid(e.code);
    const podId = detUuid(e.pod);
    await db.insert(employees).values({
      id: empId,
      code: e.code,
      name: e.name,
      podId,
      status: "active",
      weeklyOffPerWeek: 1,
      maxConsecutiveDays: 6,
      worksAsLead: e.worksAsLead ?? false,
      joinedOn: VALID_FROM,
      leftOn: null,
    });
    await db.insert(employeePodHistory).values({
      id: detUuid(`EPH_${e.code}`),
      employeeId: empId,
      podId,
      validFrom: VALID_FROM,
      validTo: null,
    });
    await db.insert(weeklyOffRules).values({
      id: detUuid(`WOR_${e.code}`),
      employeeId: empId,
      mode: "ROTATING",
      fixedWeekday: null,
      preferredWeekdays: e.preferredOffs ?? [0],
    });
  }

  // 4. Brands (20 total: 16 single-resource B01-B16, 4 multi-employee B17-B20)
  const brandDefs = [
    { code: "B01", name: "Lumora Skincare", pod: "POD_ALPHA" },
    { code: "B02", name: "Verdant Tea", pod: "POD_ALPHA" },
    { code: "B03", name: "Kiko Kids", pod: "POD_ALPHA" },
    { code: "B04", name: "Zest Protein", pod: "POD_ALPHA" },
    { code: "B05", name: "Aurelia Watches", pod: "POD_BETA" },
    { code: "B06", name: "Pebble Pets", pod: "POD_BETA" },
    { code: "B07", name: "Sutra Home", pod: "POD_BETA" },
    { code: "B08", name: "Mosaic Books", pod: "POD_BETA" },
    { code: "B09", name: "Cinder Candles", pod: "POD_GAMMA" },
    { code: "B10", name: "Maple Mobility", pod: "POD_GAMMA" },
    { code: "B11", name: "Juno Toys", pod: "POD_GAMMA" },
    { code: "B12", name: "Willow Linen", pod: "POD_GAMMA" },
    { code: "B13", name: "Cobalt Cycles", pod: "POD_DELTA" },
    { code: "B14", name: "Fennel Foods", pod: "POD_DELTA" },
    { code: "B15", name: "Orchid Jewels", pod: "POD_DELTA" },
    { code: "B16", name: "Glide Shoes", pod: "POD_DELTA" },
    { code: "B17", name: "Nordwave Apparel", pod: "POD_ALPHA" },
    { code: "B18", name: "Helix Health", pod: "POD_BETA" },
    { code: "B19", name: "Brightleaf Organics", pod: "POD_GAMMA" },
    { code: "B20", name: "Tidal Footwear", pod: "POD_GAMMA" },
  ];

  for (const b of brandDefs) {
    await db.insert(brands).values({
      id: detUuid(b.code),
      code: b.code,
      name: b.name,
      podId: detUuid(b.pod),
      active: true,
    });
  }

  // 5. Brand Processes & Assignments
  type CalMode = "ALL_365" | "DAILY_EXCEPT_HOLIDAYS" | "EXCEPT_SUNDAYS_AND_HOLIDAYS";
  type Role = "PRIMARY" | "SHARED" | "BACKUP";

  const bpDefs: Array<{
    key: string;
    brand: string;
    proc: string;
    cal: CalMode;
    minStaff?: number;
    shiftGroup?: string;
    staff: Array<{ emp: string; role: Role; load: number }>;
  }> = [
    // B01 Lumora Skincare (E01 alone + E25 backup)
    { key: "B01_CS", brand: "B01", proc: "CS", cal: "ALL_365", shiftGroup: "G_B01", staff: [{ emp: "E01", role: "PRIMARY", load: 0.4 }, { emp: "E25", role: "BACKUP", load: 0.4 }] },
    { key: "B01_ACC", brand: "B01", proc: "ACC", cal: "ALL_365", shiftGroup: "G_B01", staff: [{ emp: "E01", role: "PRIMARY", load: 0.3 }, { emp: "E25", role: "BACKUP", load: 0.3 }] },
    { key: "B01_NDR", brand: "B01", proc: "NDR", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B01", staff: [{ emp: "E01", role: "PRIMARY", load: 0.3 }, { emp: "E25", role: "BACKUP", load: 0.3 }] },

    // B02 Verdant Tea (E02 + E25 backup)
    { key: "B02_CS", brand: "B02", proc: "CS", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B02", staff: [{ emp: "E02", role: "PRIMARY", load: 0.5 }, { emp: "E25", role: "BACKUP", load: 0.5 }] },
    { key: "B02_RET", brand: "B02", proc: "RET", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B02", staff: [{ emp: "E02", role: "PRIMARY", load: 0.5 }, { emp: "E25", role: "BACKUP", load: 0.5 }] },

    // B03 Kiko Kids (E03 + E25 backup)
    { key: "B03_CS", brand: "B03", proc: "CS", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B03", staff: [{ emp: "E03", role: "PRIMARY", load: 0.5 }, { emp: "E25", role: "BACKUP", load: 0.5 }] },
    { key: "B03_NDR", brand: "B03", proc: "NDR", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B03", staff: [{ emp: "E03", role: "PRIMARY", load: 0.5 }, { emp: "E25", role: "BACKUP", load: 0.5 }] },

    // B04 Zest Protein (single-resource E04 + E25 floater backup so 365-day coverage stays publishable)
    { key: "B04_CS", brand: "B04", proc: "CS", cal: "ALL_365", shiftGroup: "G_B04", staff: [{ emp: "E04", role: "PRIMARY", load: 0.6 }, { emp: "E25", role: "BACKUP", load: 0.6 }] },
    { key: "B04_ACC", brand: "B04", proc: "ACC", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B04", staff: [{ emp: "E04", role: "PRIMARY", load: 0.4 }, { emp: "E25", role: "BACKUP", load: 0.4 }] },

    // B17 Nordwave Apparel (3 employees: E05, E06, E07)
    { key: "B17_CS", brand: "B17", proc: "CS", cal: "ALL_365", shiftGroup: "G_B17", staff: [{ emp: "E05", role: "SHARED", load: 0.6 }, { emp: "E06", role: "SHARED", load: 0.6 }, { emp: "E07", role: "BACKUP", load: 0.4 }] },
    { key: "B17_ACC", brand: "B17", proc: "ACC", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B17", staff: [{ emp: "E07", role: "PRIMARY", load: 0.4 }, { emp: "E25", role: "BACKUP", load: 0.4 }] },
    { key: "B17_NDR", brand: "B17", proc: "NDR", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B17", staff: [{ emp: "E07", role: "PRIMARY", load: 0.4 }, { emp: "E25", role: "BACKUP", load: 0.4 }] },

    // B05 Aurelia Watches (E08 + E26 backup)
    { key: "B05_CS", brand: "B05", proc: "CS", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B05", staff: [{ emp: "E08", role: "PRIMARY", load: 0.5 }, { emp: "E26", role: "BACKUP", load: 0.5 }] },
    { key: "B05_ACC", brand: "B05", proc: "ACC", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B05", staff: [{ emp: "E08", role: "PRIMARY", load: 0.5 }, { emp: "E26", role: "BACKUP", load: 0.5 }] },

    // B06 Pebble Pets (E09 + E26 backup)
    { key: "B06_CS", brand: "B06", proc: "CS", cal: "ALL_365", shiftGroup: "G_B06", staff: [{ emp: "E09", role: "PRIMARY", load: 0.5 }, { emp: "E26", role: "BACKUP", load: 0.5 }] },
    { key: "B06_NDR", brand: "B06", proc: "NDR", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B06", staff: [{ emp: "E09", role: "PRIMARY", load: 0.5 }, { emp: "E26", role: "BACKUP", load: 0.5 }] },

    // B07 Sutra Home (E10)
    { key: "B07_CS", brand: "B07", proc: "CS", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B07", staff: [{ emp: "E10", role: "PRIMARY", load: 0.5 }] },
    { key: "B07_RET", brand: "B07", proc: "RET", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B07", staff: [{ emp: "E10", role: "PRIMARY", load: 0.5 }] },

    // B08 Mosaic Books (E11 + E26 backup)
    { key: "B08_CS", brand: "B08", proc: "CS", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B08", staff: [{ emp: "E11", role: "PRIMARY", load: 0.5 }, { emp: "E26", role: "BACKUP", load: 0.5 }] },
    { key: "B08_ACC", brand: "B08", proc: "ACC", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B08", staff: [{ emp: "E11", role: "PRIMARY", load: 0.5 }, { emp: "E26", role: "BACKUP", load: 0.5 }] },

    // B18 Helix Health (3 employees: E12, E13, E14)
    { key: "B18_CS", brand: "B18", proc: "CS", cal: "ALL_365", shiftGroup: "G_B18", staff: [{ emp: "E12", role: "PRIMARY", load: 0.6 }, { emp: "E14", role: "BACKUP", load: 0.5 }, { emp: "E26", role: "BACKUP", load: 0.6 }] },
    { key: "B18_ACC", brand: "B18", proc: "ACC", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B18", staff: [{ emp: "E13", role: "PRIMARY", load: 0.5 }] },
    { key: "B18_RET", brand: "B18", proc: "RET", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B18", staff: [{ emp: "E13", role: "SHARED", load: 0.5 }, { emp: "E14", role: "SHARED", load: 0.5 }] },
    { key: "B18_NDR", brand: "B18", proc: "NDR", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B18", staff: [{ emp: "E14", role: "PRIMARY", load: 0.5 }, { emp: "E26", role: "BACKUP", load: 0.5 }] },

    // B09 Cinder Candles (E15 + E27 backup)
    { key: "B09_CS", brand: "B09", proc: "CS", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B09", staff: [{ emp: "E15", role: "PRIMARY", load: 0.8 }, { emp: "E27", role: "BACKUP", load: 0.5 }] },

    // B10 Maple Mobility (E16 + E27 backup)
    { key: "B10_CS", brand: "B10", proc: "CS", cal: "ALL_365", shiftGroup: "G_B10", staff: [{ emp: "E16", role: "PRIMARY", load: 0.5 }, { emp: "E27", role: "BACKUP", load: 0.5 }] },
    { key: "B10_NDR", brand: "B10", proc: "NDR", cal: "ALL_365", shiftGroup: "G_B10", staff: [{ emp: "E16", role: "PRIMARY", load: 0.5 }, { emp: "E27", role: "BACKUP", load: 0.5 }] },

    // B11 Juno Toys (E17)
    { key: "B11_CS", brand: "B11", proc: "CS", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B11", staff: [{ emp: "E17", role: "PRIMARY", load: 0.5 }] },
    { key: "B11_ACC", brand: "B11", proc: "ACC", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B11", staff: [{ emp: "E17", role: "PRIMARY", load: 0.5 }] },

    // B12 Willow Linen (E18 + E27 backup)
    { key: "B12_CS", brand: "B12", proc: "CS", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B12", staff: [{ emp: "E18", role: "PRIMARY", load: 0.5 }, { emp: "E27", role: "BACKUP", load: 0.5 }] },
    { key: "B12_RET", brand: "B12", proc: "RET", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B12", staff: [{ emp: "E18", role: "PRIMARY", load: 0.5 }, { emp: "E27", role: "BACKUP", load: 0.5 }] },

    // B19 Brightleaf Organics (2 employees: E19, E20 + E27 backup)
    { key: "B19_CS", brand: "B19", proc: "CS", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B19", staff: [{ emp: "E19", role: "SHARED", load: 0.5 }, { emp: "E20", role: "SHARED", load: 0.5 }] },
    { key: "B19_ACC", brand: "B19", proc: "ACC", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B19", staff: [{ emp: "E19", role: "PRIMARY", load: 0.5 }, { emp: "E27", role: "BACKUP", load: 0.5 }] },
    { key: "B19_NDR", brand: "B19", proc: "NDR", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_B19", staff: [{ emp: "E20", role: "PRIMARY", load: 0.5 }, { emp: "E27", role: "BACKUP", load: 0.5 }] },

    // B20 Tidal Footwear (2 employees: E21, E22)
    { key: "B20_CS", brand: "B20", proc: "CS", cal: "ALL_365", shiftGroup: "G_B20", staff: [{ emp: "E21", role: "SHARED", load: 0.6 }, { emp: "E22", role: "SHARED", load: 0.5 }] },
    { key: "B20_ACC", brand: "B20", proc: "ACC", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_B20", staff: [{ emp: "E22", role: "PRIMARY", load: 0.4 }] },

    // B13 Cobalt Cycles + B14 Fennel Foods (Cross-brand E23 + E28 backup)
    { key: "B13_CS", brand: "B13", proc: "CS", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_DELTA_SHARED", staff: [{ emp: "E23", role: "PRIMARY", load: 0.3 }, { emp: "E28", role: "BACKUP", load: 0.3 }] },
    { key: "B13_NDR", brand: "B13", proc: "NDR", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_DELTA_SHARED", staff: [{ emp: "E23", role: "PRIMARY", load: 0.3 }, { emp: "E28", role: "BACKUP", load: 0.3 }] },
    { key: "B14_CS", brand: "B14", proc: "CS", cal: "ALL_365", shiftGroup: "G_DELTA_SHARED", staff: [{ emp: "E23", role: "PRIMARY", load: 0.4 }, { emp: "E28", role: "BACKUP", load: 0.4 }] },

    // B15 Orchid Jewels + B16 Glide Shoes (Cross-brand E24 + E28 backup)
    { key: "B15_CS", brand: "B15", proc: "CS", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_DELTA_24", staff: [{ emp: "E24", role: "PRIMARY", load: 0.3 }, { emp: "E28", role: "BACKUP", load: 0.3 }] },
    { key: "B15_ACC", brand: "B15", proc: "ACC", cal: "EXCEPT_SUNDAYS_AND_HOLIDAYS", shiftGroup: "G_DELTA_24", staff: [{ emp: "E24", role: "PRIMARY", load: 0.3 }, { emp: "E28", role: "BACKUP", load: 0.3 }] },
    { key: "B16_CS", brand: "B16", proc: "CS", cal: "DAILY_EXCEPT_HOLIDAYS", shiftGroup: "G_DELTA_24", staff: [{ emp: "E24", role: "PRIMARY", load: 0.4 }, { emp: "E28", role: "BACKUP", load: 0.4 }] },
  ];

  for (const bp of bpDefs) {
    const bpId = detUuid(`BP_${bp.key}`);
    await db.insert(brandProcesses).values({
      id: bpId,
      brandId: detUuid(bp.brand),
      processId: detUuid(`PROC_${bp.proc}`),
      calendarMode: bp.cal,
      shiftStart: "09:00",
      shiftEnd: "18:00",
      shiftGroupId: bp.shiftGroup ?? `G_${bp.brand}`,
      defaultMinStaff: bp.minStaff ?? 1,
      validFrom: VALID_FROM,
      validTo: null,
    });

    for (const st of bp.staff) {
      await db.insert(assignments).values({
        id: detUuid(`ASG_${bp.key}_${st.emp}`),
        employeeId: detUuid(st.emp),
        brandProcessId: bpId,
        role: st.role,
        loadUnits: st.load,
        validFrom: VALID_FROM,
        validTo: null,
      });
    }
  }

  // 6. Special Coverage Requirements
  // B17 Nordwave CS: Fri (5), Sat (6), Sun (0) min_staff = 2
  for (const wd of [5, 6, 0]) {
    await db.insert(coverageRequirements).values({
      id: detUuid(`COV_B17_CS_WD_${wd}`),
      brandProcessId: detUuid("BP_B17_CS"),
      daySelector: "weekday",
      weekday: wd,
      minStaff: 2,
      validFrom: VALID_FROM,
      validTo: null,
    });
  }
  // B20 Tidal Footwear CS: Sat (6) min_staff = 2 and 25 Dec 2026 min_staff = 2
  await db.insert(coverageRequirements).values({
    id: detUuid("COV_B20_CS_SAT"),
    brandProcessId: detUuid("BP_B20_CS"),
    daySelector: "weekday",
    weekday: 6,
    minStaff: 2,
    validFrom: VALID_FROM,
    validTo: null,
  });
  await db.insert(coverageRequirements).values({
    id: detUuid("COV_B20_CS_XMAS"),
    brandProcessId: detUuid("BP_B20_CS"),
    daySelector: "date",
    dateFrom: "2026-12-25",
    dateTo: "2026-12-25",
    minStaff: 2,
    validFrom: VALID_FROM,
    validTo: null,
  });

  // 7. Holidays
  const holidayDefs = [
    { key: "HOL_XMAS", date: "2026-12-25", name: "Christmas Day", brand: null },
    { key: "HOL_NY27", date: "2027-01-01", name: "New Year's Day", brand: null },
    { key: "HOL_REP27", date: "2027-01-26", name: "Republic Day", brand: null },
    { key: "HOL_B11_DEC11", date: "2026-12-11", name: "Juno Toys Annual Offsite", brand: "B11" },
  ];
  for (const h of holidayDefs) {
    await db.insert(holidays).values({
      id: detUuid(h.key),
      date: h.date,
      name: h.name,
      scopeBrandId: h.brand ? detUuid(h.brand) : null,
    });
  }

  // 8. Leave Requests (approved + pending for live demo)
  await db.insert(leaveRequests).values([
    {
      id: detUuid("LR_E23_DEC14"),
      employeeId: detUuid("E23"),
      dateFrom: "2026-12-14",
      dateTo: "2026-12-15",
      type: "planned",
      status: "approved",
      reason: "Family wedding (cross-brand B13 + B14)",
    },
    {
      id: detUuid("LR_E12_DEC21"),
      employeeId: detUuid("E12"),
      dateFrom: "2026-12-21",
      dateTo: "2026-12-21",
      type: "planned",
      status: "approved",
      reason: "Personal appointment (B18 CS)",
    },
    {
      id: detUuid("LR_E01_DEC09_PENDING"),
      employeeId: detUuid("E01"),
      dateFrom: "2026-12-09",
      dateTo: "2026-12-09",
      type: "planned",
      status: "requested",
      reason: "Pending demo request: Single-resource B01 impact",
    },
    {
      id: detUuid("LR_E05_DEC12_PENDING"),
      employeeId: detUuid("E05"),
      dateFrom: "2026-12-12",
      dateTo: "2026-12-12",
      type: "planned",
      status: "requested",
      reason: "Pending demo request: Nordwave Sat 2-person CS impact",
    },
  ]);

  // 9. Comp-Offs
  await db.insert(compOffs).values([
    {
      id: detUuid("CO_E16_DEC28"),
      employeeId: detUuid("E16"),
      earnedOn: "2026-11-29",
      redeemOn: "2026-12-28",
      status: "approved",
    },
    {
      id: detUuid("CO_E24_DEC24"),
      employeeId: detUuid("E24"),
      earnedOn: "2026-11-22",
      redeemOn: "2026-12-24",
      status: "approved",
    },
  ]);

  return { skipped: false, employees: empDefs.length, brands: brandDefs.length, pods: podDefs.length };
}

if (require.main === module) {
  seedDatabase()
    .then(async (res) => {
      console.log("Seed result:", res);
      await closeDb();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Seed failed:", err);
      await closeDb();
      process.exit(1);
    });
}
