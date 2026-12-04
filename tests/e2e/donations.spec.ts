import { expect, test } from "@playwright/test";
import { login } from "./fixtures";

test.describe("donations and inventory", () => {
  test("record a two-unit donation and see the bags in inventory", async ({ page }) => {
    await login(page);
    // create a donor to donate
    await page.goto("/admin/donors/new");
    await page.getByLabel("Full name").fill("E2E Inventory Donor");
    await page.getByLabel("Blood group").selectOption("AB_NEG");
    await page.getByLabel("Date of birth").fill("1988-08-08");
    await page.getByLabel("Phone number").fill("+92 301 7654321");
    await page.getByLabel("City").fill("Karachi");
    await page.getByLabel("Area / locality").fill("Clifton");
    await page.getByRole("button", { name: "Register donor" }).click();
    await expect(page).toHaveURL(/saved=1/);

    await page.getByRole("link", { name: "Record donation" }).click();
    await expect(page.getByRole("heading", { name: "Record donation" })).toBeVisible();
    await page.getByRole("button", { name: "Add unit" }).click();
    await page.getByLabel("Component").nth(1).selectOption("PLASMA");
    const submit = page.getByRole("button", { name: "Save donation" });
    await expect(submit).toBeEnabled();
    await submit.click();

    await expect(page).toHaveURL(/\/admin\/donations\/[a-z0-9]+\?saved=1/);
    await expect(page.getByText(/2 bag\(s\) added to inventory/)).toBeVisible();
    await expect(page.locator("table").getByText(/^BAG-/)).toHaveCount(2);

    const reference = (await page.getByRole("heading", { level: 1 }).textContent())?.trim() ?? "";
    expect(reference).toMatch(/^DON-\d{8}-/);
    await page.goto(`/admin/inventory?q=${reference}`);
    await expect(page.getByRole("region", { name: "Inventory units" }).getByText(/^BAG-/)).toHaveCount(2);
  });
});
