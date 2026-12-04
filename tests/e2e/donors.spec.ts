import { expect, test } from "@playwright/test";
import { login } from "./fixtures";

test.describe("donor management", () => {
  test("register a donor, keep input on validation errors, then withdraw consent", async ({ page }) => {
    await login(page);
    await page.goto("/admin/donors/new");

    await page.getByLabel("Full name").fill("E2E Donor Person");
    await page.getByLabel("Blood group").selectOption("B_NEG");
    await page.getByLabel("Date of birth").fill("1992-03-04");
    await page.getByLabel("Phone number").fill("0300 1234567"); // missing country code
    await page.getByLabel("City").fill("Lahore");
    await page.getByLabel("Area / locality").fill("Model Town");
    await page.getByRole("button", { name: "Register donor" }).click();

    await expect(page.getByText(/must be in international format/)).toBeVisible();
    await expect(page.getByLabel("Full name")).toHaveValue("E2E Donor Person");
    await expect(page.getByLabel("Public contact consent")).not.toBeChecked();

    await page.getByLabel("Phone number").fill("+92 300 1234567");
    await page.getByLabel("Public contact consent").check();
    await page.getByRole("button", { name: "Register donor" }).click();

    await expect(page).toHaveURL(/\/admin\/donors\/[a-z0-9]+\?saved=1/);
    await expect(page.getByRole("heading", { name: "E2E Donor Person" })).toBeVisible();
    await expect(page.getByText("Public consent", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Withdraw public consent" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Withdraw consent" }).click();
    await expect(page.getByText(/no longer appears in public searches/)).toBeVisible();
    await expect(page.getByText("No public consent")).toBeVisible();

    await page.goto("/admin/donors?q=E2E+Donor");
    await expect(page.getByRole("link", { name: "E2E Donor Person" })).toBeVisible();
  });
});
