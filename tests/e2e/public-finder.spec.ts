import { expect, test, type Page } from "@playwright/test";

const DISCLAIMER =
  "Blood-group compatibility shown here is preliminary. Final transfusion suitability must be confirmed by qualified medical staff through appropriate testing and crossmatching.";

/** The E2E server trusts X-Forwarded-For, so each test gets its own rate-limit bucket. */
async function asClient(page: Page, ip: string) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
}

/** Distinct per test and per project (desktop/mobile) so buckets never collide. */
const ipFor = (n: number) => `198.51.100.${n + (test.info().project.name === "mobile" ? 100 : 0)}`;

test.describe("public donor finder", () => {
  test("manual search shows consenting donors with call and WhatsApp links", async ({ page }) => {
    await asClient(page, ipFor(1));
    await page.addInitScript(() => {
      const orig = navigator.geolocation?.getCurrentPosition?.bind(navigator.geolocation);
      if (!orig) return;
      navigator.geolocation.getCurrentPosition = (...args: Parameters<Geolocation["getCurrentPosition"]>) => {
        (window as unknown as { __geoAsked: boolean }).__geoAsked = true;
        return orig(...args);
      };
    });
    await page.goto("/find-donors?group=AB_POS");
    await expect(page.getByRole("heading", { name: "Find blood donors" })).toBeVisible();
    await expect(page.getByText(DISCLAIMER)).toBeVisible();
    await expect(page.getByRole("radio", { name: "AB+" })).toBeChecked();
    const geoRequested = await page.evaluate(() => !!(window as unknown as { __geoAsked?: boolean }).__geoAsked);
    expect(geoRequested).toBe(false); // never requested on page load

    await page.getByLabel("City").fill("Lahore");
    await page.getByRole("button", { name: "Search donors" }).click();
    const heading = page.getByRole("heading", { name: /donors? found for AB\+/ });
    await expect(heading).toBeVisible();
    const cards = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "Call" }) });
    expect(await cards.count()).toBeGreaterThan(0);
    // Exact matches are listed before compatible matches.
    const labels = await cards.locator("text=/^(Exact|Compatible) match$/").allTextContents();
    expect(labels.length).toBe(await cards.count());
    const firstCompatible = labels.indexOf("Compatible match");
    if (firstCompatible >= 0) expect(labels.slice(firstCompatible)).not.toContain("Exact match");
    await expect(cards.first().getByText("Eligible to donate")).toBeVisible();
    expect(await cards.first().getByRole("link", { name: "Call" }).getAttribute("href")).toMatch(/^tel:\+\d{8,15}$/);
    const wa = page.getByRole("link", { name: "WhatsApp" }).first();
    if (await wa.count()) {
      expect(await wa.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/\d{8,15}\?text=Hello%2C%20I%20found/);
      expect(await wa.getAttribute("target")).toBe("_blank");
      expect(await wa.getAttribute("rel")).toContain("noopener");
    }
    await expect(page.getByText(/Distances could not be calculated/)).toBeVisible();
    // Input is kept after searching.
    await expect(page.getByLabel("City")).toHaveValue("Lahore");
  });

  test("denied geolocation does not break manual search", async ({ page, context }) => {
    await context.clearPermissions();
    await asClient(page, ipFor(2));
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (_ok, err) =>
        err?.({ code: 1, message: "denied", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError);
    });
    await page.goto("/find-donors");
    await page.getByRole("button", { name: "Use my current location" }).click();
    await expect(page.getByText("Location permission was denied. You can still search by city and area.")).toBeVisible();
    await page.getByRole("radio", { name: "O+" }).check({ force: true });
    await page.getByLabel("City").fill("Karachi");
    await page.getByRole("button", { name: "Search donors" }).click();
    await expect(page.getByRole("heading", { name: /found for O\+/ })).toBeVisible();
  });

  test("shared location sorts by distance", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 31.5204, longitude: 74.3587 });
    await asClient(page, ipFor(3));
    await page.goto("/find-donors");
    await page.getByRole("radio", { name: "AB+" }).check({ force: true });
    await page.getByRole("button", { name: "Use my current location" }).click();
    await expect(page.getByText("Using your current location to sort donors by distance.")).toBeVisible();
    await page.getByRole("button", { name: "Search donors" }).click();
    await expect(page.getByRole("heading", { name: /found for AB\+/ })).toBeVisible();
    await expect(page.getByText(/km away/).first()).toBeVisible();
  });

  test("searches are rate limited server-side", async ({ page }) => {
    await asClient(page, ipFor(50));
    await page.goto("/find-donors?group=A_POS");
    await page.getByLabel("City").fill("Lahore");
    const submit = page.getByRole("button", { name: "Search donors" });
    for (let i = 0; i < 5; i++) {
      await submit.click();
      await expect(page.getByRole("heading", { name: /found for A\+/ })).toBeVisible();
    }
    await submit.click();
    await expect(page.getByText(/Too many searches/)).toBeVisible();
  });
});
