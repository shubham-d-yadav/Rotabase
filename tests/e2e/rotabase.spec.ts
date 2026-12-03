import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const MANAGER_EMAIL = process.env.DEMO_MANAGER_EMAIL || "manager@rotabase.local";
const MANAGER_PASS = process.env.DEMO_MANAGER_PASSWORD || "";

test.describe("Rotabase End-to-End & Accessibility", () => {
  test("Login, Generate Dec 2026, 5 views, Conflict Center (B04), Change Impact (E01 & E05), Publish Gate, Axe & Responsive", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const txt = msg.text();
        if (!txt.includes("422 (Unprocessable Entity)")) {
          consoleErrors.push(txt);
        }
      }
    });

    // 0. Landing page for unauthenticated visitor
    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: /Smart roster scheduling, without blind spots/i,
      })
    ).toBeVisible();
    await page.getByRole("button", { name: /Conflict Guard/i }).click();
    await expect(page.getByText(/Publish Blocked/i).first()).toBeVisible();

    // 1. Login
    await page.goto("/login");
    await page.getByLabel("Email").fill(MANAGER_EMAIL);
    await page.getByLabel("Password").fill(MANAGER_PASS);
    await page.getByRole("button", { name: "Sign in to Rotabase" }).click();
    await page.waitForURL("**/overview**");
    await expect(page.getByRole("heading", { name: "Operations Overview" })).toBeVisible();

    // 2. Navigate to Monthly Roster & Generate December 2026 (0 CRITICAL conflicts)
    await page.goto("/roster");
    await page.getByRole("button", { name: /^Generate$/i }).click();
    await expect(page.getByText(/Valid Draft/i).first()).toBeVisible({ timeout: 20000 });

    // 3. Verify 5 stakeholder view tabs render
    for (const tab of ["company", "pod", "brand", "process", "employee"]) {
      await page.getByRole("tab", { name: new RegExp(`^${tab}$`, "i") }).click();
      await expect(page.getByRole("grid")).toBeVisible();
    }
    await page.getByRole("tab", { name: /^company$/i }).click();

    // 4. Verify keyboard navigation & Cell Drawer (Esc closes)
    const firstCell = page.locator('button[data-grid-row="0"][data-grid-col="0"]');
    await firstCell.focus();
    await page.keyboard.press("ArrowRight");
    const secondCell = page.locator('button[data-grid-row="0"][data-grid-col="1"]');
    await expect(secondCell).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    // 5. Verify B01 Dec 25 coverage strip (uncheck "Show only problems" since baseline has 0 gaps)
    await page.getByLabel("Show only problems").uncheck();
    await expect(page.getByText("B01-CS")).toBeVisible();
    await expect(page.getByText("B01-NDR")).toBeVisible();

    // 6. Conflict Center shows 0 CRITICAL and soft preference notices
    await page.goto("/conflicts");
    await expect(page.getByRole("button", { name: /CRITICAL \(0\)/i })).toBeVisible();
    await expect(page.getByText("PREFERENCE_VIOLATED").first()).toBeVisible();

    // 7. Change Impact: E01 on 2026-12-09 & E05 on 2026-12-12
    await page.goto("/impact");
    await page.locator("select").nth(2).selectOption({ index: 0 }); // E01
    await page.getByLabel("From Date").fill("2026-12-09");
    await page.getByRole("button", { name: /Analyze/i }).click();
    await expect(page.getByText("B01").first()).toBeVisible();
    await expect(page.getByText("E25 Rohan Bhat (Floater)").first()).toBeVisible();

    // E05 on 2026-12-12 (Nordwave CS 1/2 capacity rejection)
    await page.locator("select").nth(2).selectOption({ index: 4 }); // E05
    await page.getByLabel("From Date").fill("2026-12-12");
    await page.getByRole("button", { name: /Analyze/i }).click();
    await expect(page.getByText(/Capacity limit reached/i).first()).toBeVisible();

    // 7b. Team, Brands master-detail & Availability calendar
    await page.goto("/team");
    await expect(page.getByRole("heading", { name: "Team & Pods" })).toBeVisible();
    await page.goto("/brands");
    await expect(page.getByRole("heading", { name: "Brands & Processes" })).toBeVisible();
    await page.goto("/availability");
    await expect(page.getByText(/TEAM CALENDAR/i)).toBeVisible();

    // 8. Versions & Publish Gate publishes clean Dec 2026 baseline
    await page.goto("/versions");
    await page.getByRole("button", { name: /Publish/i }).first().click();
    await expect(page.getByText(/Published/i).first()).toBeVisible({ timeout: 15000 });

    // 9. Axe accessibility check on /roster at 1440px
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/roster");
    await expect(page.getByRole("grid")).toBeVisible();
    const axe = await new AxeBuilder({ page }).analyze();
    const seriousOrCritical = axe.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical"
    );
    expect(seriousOrCritical).toEqual([]);

    // 10. Responsive viewports (1024px & 390px)
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.getByRole("grid")).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByLabel("Mobile navigation")).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });
});
