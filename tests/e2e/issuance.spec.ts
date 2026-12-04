import { expect, test } from "@playwright/test";
import { login } from "./fixtures";

test.describe("blood issuance", () => {
  test("issues by FEFO, rejects over-requests, and shows history", async ({ page }) => {
    await login(page);
    await page.goto("/admin/issuance/new");
    await page.getByLabel("Blood group").selectOption("A_POS");
    await page.getByLabel("Component").selectOption("PLASMA");
    await expect(page.getByText(/issuable unit\(s\) in stock/)).toBeVisible();

    // Over-request: nothing is issued and the form keeps its input.
    await page.getByLabel("Number of units").fill("10");
    await page.getByLabel("Patient name").fill("E2E Patient");
    await page.getByLabel("Hospital").fill("E2E Hospital");
    await page.getByLabel("Purpose").fill("Surgery");
    const submit = page.getByRole("button", { name: "Issue blood" });
    await expect(submit).toBeEnabled();
    await page.getByLabel("Component").selectOption("PLATELETS");
    await submit.click();
    await expect(page.getByRole("alert").filter({ hasText: /No units were issued/ })).toBeVisible();
    await expect(page.getByLabel("Patient name")).toHaveValue("E2E Patient");

    await page.getByLabel("Component").selectOption("PLASMA");
    await page.getByLabel("Number of units").fill("2");
    await page.getByRole("button", { name: "Issue blood" }).click();
    await expect(page).toHaveURL(/\/admin\/issuance\/[a-z0-9]+\?saved=1/);
    await expect(page.getByText(/2 unit\(s\) allocated by earliest expiry/)).toBeVisible();
    await expect(page.getByRole("region", { name: "Allocated bags" }).getByText(/^BAG-/)).toHaveCount(2);

    await page.goto("/admin/issuance?q=E2E+Patient");
    await expect(page.getByRole("cell", { name: "E2E Patient" })).toBeVisible();
  });
});
