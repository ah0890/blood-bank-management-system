import { defineConfig, devices } from "@playwright/test";

const PORT = 3210;
const E2E_DB = "file:./tests/.tmp/e2e.db";

/**
 * E2E tests run against a production build using a throwaway database (tests/.tmp/e2e.db)
 * that is migrated and seeded with synthetic data by tests/e2e/prepare.ts.
 * Run `npm run build` first; `npm run test:e2e` then starts `next start` itself.
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 45_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /public|responsive/ },
  ],
  webServer: {
    command: `npx tsx tests/e2e/prepare.ts && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: E2E_DB,
      AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123456789abc",
      APP_TIMEZONE: "Asia/Karachi",
      TRUST_PROXY: "true",
    },
  },
});
