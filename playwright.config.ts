import { defineConfig, devices } from "@playwright/test";

const externalBaseUrl = process.env.E2E_BASE_URL;
const baseURL = (externalBaseUrl || "http://127.0.0.1:3010").replace(/\/+$/, "");

/**
 * Browser smoke tests. Without `E2E_BASE_URL`, Playwright starts the local dev
 * server with placeholder env values — every smoke test stays on signed-out
 * pages, so no MongoDB connection or store fetch is required. Set
 * `E2E_BASE_URL=https://pricetracked.vercel.app` to run the same checks
 * against a deployed site.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL,
    trace: "on-first-retry"
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // CI installs the bundled Chromium; locally you can reuse an installed
        // browser with e.g. `PLAYWRIGHT_CHANNEL=chrome bun run test:e2e`.
        channel: process.env.PLAYWRIGHT_CHANNEL || undefined
      }
    }
  ],
  webServer: externalBaseUrl
    ? undefined
    : {
        command: "bun run dev",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: {
          AUTH_SECRET: "e2e-placeholder-not-a-real-secret",
          MONGODB_URI: "mongodb://127.0.0.1:27017/e2e-placeholder",
          NEXT_TELEMETRY_DISABLED: "1"
        }
      }
});
