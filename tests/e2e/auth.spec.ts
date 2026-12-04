import { expect, test } from "@playwright/test";
import { E2E_ADMIN, E2E_STAFF, login } from "./fixtures";

test.describe("admin authentication", () => {
  test("unauthenticated visitors are redirected to sign in", async ({ page }) => {
    await page.goto("/admin/donors");
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fdonors/);
  });

  test("a forged session cookie does not grant access", async ({ page, context }) => {
    await context.addCookies([{ name: "bb_session", value: "forged-value", url: "http://localhost:3210" }]);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("invalid credentials are rejected with a generic message", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("E-mail").fill(E2E_STAFF.email);
    await page.getByLabel("Password").fill("definitely-wrong-123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Invalid e-mail or password." })).toBeVisible();
    await expect(page.getByLabel("E-mail")).toHaveValue(E2E_STAFF.email);
  });

  test("valid login sets an httpOnly session cookie, and logout ends the session", async ({ page, context }) => {
    await login(page, E2E_ADMIN);
    const cookie = (await context.cookies()).find((c) => c.name === "bb_session");
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    await page.getByRole("button", { name: "Sign out" }).first().click();
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("pages carry a nonce-based CSP", async ({ page }) => {
    const res = await page.goto("/");
    const csp = res?.headers()["content-security-policy"] ?? "";
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(csp).toContain("frame-ancestors 'none'");
  });
});
