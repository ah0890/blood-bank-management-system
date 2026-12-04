import { expect, type Page } from "@playwright/test";

/** Throwaway credentials that exist only in the disposable E2E database. */
export const E2E_ADMIN = { email: "e2e-admin@example.test", password: "e2e-Password-12345" };
export const E2E_STAFF = { email: "e2e-staff@example.test", password: "e2e-Password-12345" };

export async function login(page: Page, who = E2E_ADMIN) {
  await page.goto("/admin/login");
  await page.getByLabel("E-mail").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}
