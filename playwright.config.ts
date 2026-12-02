import { defineConfig, devices } from "@playwright/test";

declare const process: { env: Record<string, string | undefined> };

/**
 * D5: screen tests against the production build (vite preview), phone-sized, local data only.
 * CI installs Playwright's Chromium; locally set PW_CHROME=/usr/bin/google-chrome to use a system Chrome.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    ...devices["Pixel 7"],
    baseURL: "http://localhost:4173",
    timezoneId: "America/Chicago",
    launchOptions: process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {},
    screenshot: "only-on-failure",
  },
  webServer: { command: "npx vite preview --port 4173 --strictPort", url: "http://localhost:4173", reuseExistingServer: !process.env.CI },
});
