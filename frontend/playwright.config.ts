import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  use: {
    browserName: "chromium",
    baseURL: "http://127.0.0.1:1420",
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  },
  webServer: {
    command: "npm --prefix .. run dev:web",
    url: "http://127.0.0.1:1420/api/v1/health",
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
