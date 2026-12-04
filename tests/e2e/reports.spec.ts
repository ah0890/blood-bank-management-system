import { expect, test } from "@playwright/test";
import { login } from "./fixtures";

test.describe("daily reports", () => {
  test("exports require authentication", async ({ request }) => {
    const res = await request.get("/api/admin/reports/daily?format=csv");
    expect(res.status()).toBe(401);
  });

  test("shows the report, filters by date, and exports CSV and PDF", async ({ page }) => {
    await login(page);
    await page.goto("/admin/reports");
    await expect(page.getByRole("heading", { name: "Daily report" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Daily report by blood group" })).toBeVisible();
    await expect(page.getByRole("figure", { name: "Units added vs issued, last 7 days" })).toBeVisible();

    // A past day from the seeded history.
    const past = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
    await page.getByLabel("Report date").fill(past);
    await page.getByRole("button", { name: "Show report" }).click();
    await expect(page).toHaveURL(new RegExp(`date=${past}`));
    await expect(page.getByRole("link", { name: "Today" })).toBeVisible();

    const csv = await page.request.get(`/api/admin/reports/daily?format=csv&date=${past}`);
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(csv.headers()["content-disposition"]).toContain(`daily-report-${past}.csv`);
    expect(await csv.text()).toContain("Blood group,Opening,Added,Issued");

    const pdf = await page.request.get(`/api/admin/reports/daily?format=pdf&date=${past}`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

    const future = await page.request.get("/api/admin/reports/daily?format=csv&date=2999-01-01");
    expect(future.status()).toBe(400);
  });
});
