#!/usr/bin/env node
/**
 * Production smoke test for Rotabase (zero external dependencies).
 * Usage: BASE_URL=https://rotabase.vercel.app npm run smoke
 */

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

function getDefaultKolkataMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "12";
  return `${y}-${m}`;
}

function extractCookie(res) {
  const setCookies =
    typeof res.headers.getSetCookie === "function"
      ? res.headers.getSetCookie()
      : [res.headers.get("set-cookie")].filter(Boolean);
  for (const c of setCookies) {
    const m = c.match(/rotabase_session=[^;]+/);
    if (m) return m[0];
  }
  return "";
}

async function loginRole(role) {
  const demoRes = await fetch(`${BASE_URL}/api/auth/demo`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-requested-with": "rotabase",
    },
    body: JSON.stringify({ role }),
  });
  if (demoRes.ok) {
    return extractCookie(demoRes);
  }
  const email =
    role === "manager"
      ? process.env.DEMO_MANAGER_EMAIL || "manager@rotabase.local"
      : process.env.DEMO_VIEWER_EMAIL || "viewer@rotabase.local";
  const password =
    role === "manager"
      ? process.env.DEMO_MANAGER_PASSWORD || ""
      : process.env.DEMO_VIEWER_PASSWORD || "";
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-requested-with": "rotabase",
    },
    body: JSON.stringify({ email, password }),
  });
  if (!loginRes.ok) {
    throw new Error(`Login failed for ${role}: HTTP ${loginRes.status}`);
  }
  return extractCookie(loginRes);
}

let passed = 0;
let failed = 0;

async function step(name, fn) {
  try {
    const detail = await fn();
    passed++;
    console.log(`PASS | ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (err) {
    failed++;
    console.error(`FAIL | ${name} — ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  console.log(`Running Rotabase smoke suite against ${BASE_URL}`);
  let managerCookie = "";
  let viewerCookie = "";
  let rosterId = "";
  let versionId = "";
  const month = getDefaultKolkataMonth();

  await step("1. GET /welcome returns 200", async () => {
    const res = await fetch(`${BASE_URL}/welcome`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    return "HTTP 200";
  });

  await step("2. Manager login & overview critical conflicts = 0", async () => {
    managerCookie = await loginRole("manager");
    if (!managerCookie) throw new Error("No session cookie returned");

    const rRes = await fetch(`${BASE_URL}/api/rosters?month=${month}`, {
      headers: { cookie: managerCookie },
    });
    if (!rRes.ok) throw new Error(`GET /api/rosters?month=${month} -> ${rRes.status}`);
    const rJson = await rRes.json();
    rosterId = rJson.roster?.id;
    if (!rosterId) throw new Error("Missing roster.id");

    const latest = rJson.versions?.[0];
    if (latest) {
      const cRes = await fetch(`${BASE_URL}/api/versions/${latest.id}/conflicts?severity=CRITICAL`, {
        headers: { cookie: managerCookie },
      });
      if (!cRes.ok) throw new Error(`GET conflicts -> ${cRes.status}`);
      const cJson = await cRes.json();
      if ((cJson.conflicts ?? []).length !== 0) {
        throw new Error(`Expected 0 critical conflicts, got ${cJson.conflicts.length}`);
      }
    }
    return `month=${month}, rosterId=${rosterId.slice(0, 8)}`;
  });

  await step("3. Generate, validate, and publish succeed for default month", async () => {
    const genRes = await fetch(`${BASE_URL}/api/rosters/${rosterId}/generate`, {
      method: "POST",
      headers: {
        cookie: managerCookie,
        "content-type": "application/json",
        "x-requested-with": "rotabase",
      },
      body: JSON.stringify({}),
    });
    if (!genRes.ok) throw new Error(`Generate failed: HTTP ${genRes.status}`);
    const genJson = await genRes.json();
    versionId = genJson.versionId;
    if (!versionId) throw new Error("Missing versionId from generate");

    const valRes = await fetch(`${BASE_URL}/api/versions/${versionId}/validate`, {
      method: "POST",
      headers: { cookie: managerCookie, "x-requested-with": "rotabase" },
    });
    if (!valRes.ok) throw new Error(`Validate failed: HTTP ${valRes.status}`);
    const valJson = await valRes.json();
    const critCount = valJson.summary?.criticalCount ?? 0;
    if (critCount !== 0) throw new Error(`Expected 0 criticals after validate, got ${critCount}`);

    const pubRes = await fetch(`${BASE_URL}/api/versions/${versionId}/publish`, {
      method: "POST",
      headers: { cookie: managerCookie, "x-requested-with": "rotabase" },
    });
    if (!pubRes.ok) throw new Error(`Publish failed: HTTP ${pubRes.status}`);
    const pubJson = await pubRes.json();
    if (!pubJson.published) throw new Error("Publish returned published=false");
    return `versionId=${versionId.slice(0, 8)}, published=true`;
  });

  await step("4. CSV export returns text/csv with expected header row", async () => {
    const csvRes = await fetch(`${BASE_URL}/api/versions/${versionId}/export?format=csv`, {
      headers: { cookie: managerCookie },
    });
    if (!csvRes.ok) throw new Error(`Export failed: HTTP ${csvRes.status}`);
    const ct = csvRes.headers.get("content-type") || "";
    if (!ct.includes("text/csv")) throw new Error(`Unexpected content-type: ${ct}`);
    const body = await csvRes.text();
    const firstLine = body.split(/\r?\n/)[0] || "";
    if (!firstLine.includes("EmployeeCode") || !firstLine.includes("TotalLoad")) {
      throw new Error(`Unexpected CSV header: ${firstLine}`);
    }
    return firstLine;
  });

  await step("5. Viewer login: POST to generate returns 403", async () => {
    viewerCookie = await loginRole("viewer");
    if (!viewerCookie) throw new Error("No viewer session cookie");
    const res = await fetch(`${BASE_URL}/api/rosters/${rosterId}/generate`, {
      method: "POST",
      headers: {
        cookie: viewerCookie,
        "content-type": "application/json",
        "x-requested-with": "rotabase",
      },
      body: JSON.stringify({}),
    });
    if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    return "HTTP 403";
  });

  await step("6. POST without Origin and without x-requested-with returns 403", async () => {
    const res = await fetch(`${BASE_URL}/api/holidays`, {
      method: "POST",
      headers: {
        cookie: managerCookie,
        "content-type": "application/json",
      },
      body: JSON.stringify({ date: "2032-01-01", name: "Should Block" }),
    });
    if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    return "HTTP 403";
  });

  await step("7. GET /api/versions/not-a-uuid/conflicts returns 400", async () => {
    const res = await fetch(`${BASE_URL}/api/versions/not-a-uuid/conflicts`, {
      headers: { cookie: managerCookie },
    });
    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    return "HTTP 400";
  });

  await step("8. POST same holiday twice returns 409 on second call", async () => {
    const day = String((Math.floor(Date.now() / 1000) % 28) + 1).padStart(2, "0");
    const yr = 2030 + (Math.floor(Date.now() / 10000) % 8);
    const payload = { date: `${yr}-08-${day}`, name: `Smoke Holiday ${Date.now()}` };

    const r1 = await fetch(`${BASE_URL}/api/holidays`, {
      method: "POST",
      headers: {
        cookie: managerCookie,
        "content-type": "application/json",
        "x-requested-with": "rotabase",
      },
      body: JSON.stringify(payload),
    });
    if (r1.status !== 201) throw new Error(`First POST expected 201, got ${r1.status}`);

    const r2 = await fetch(`${BASE_URL}/api/holidays`, {
      method: "POST",
      headers: {
        cookie: managerCookie,
        "content-type": "application/json",
        "x-requested-with": "rotabase",
      },
      body: JSON.stringify(payload),
    });
    if (r2.status !== 409) throw new Error(`Duplicate POST expected 409, got ${r2.status}`);
    return `${payload.date} -> 201 then 409`;
  });

  console.log(`\nSmoke summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Smoke runner crashed:", err);
  process.exit(1);
});
