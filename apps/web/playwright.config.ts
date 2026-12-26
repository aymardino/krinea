/**
 * End-to-end tests of the review workspace (D-72): a real API on a throwaway SQLite database
 * and the built web app in front of it, driven by Chromium. Each test signs up a user of its
 * own and creates its own review, so tests do not share records.
 *
 *   pnpm build && pnpm test:e2e      (the tests run the standalone build, as the Dockerfile does)
 *
 * The API runs from ../api with the Python environment on the PATH (pip install -e "apps/api[dev]").
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Other ports let two copies of the repository run their tests at the same time.
const WEB_PORT = Number(process.env.E2E_WEB_PORT || 3765);
const API_PORT = Number(process.env.E2E_API_PORT || 8765);
// The web proxy authenticates itself to the API with this key (D-23): both sides get it.
const KEY = "e2e-secret-key-not-for-production";
const data = mkdtempSync(path.join(tmpdir(), "krinea-e2e-"));

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    locale: "fr-FR",
    trace: "retain-on-failure",
    // A browser already on the machine can stand in for Playwright's own download.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, testIgnore: /touch\.spec\.ts/ },
    { name: "touch", use: { ...devices["Pixel 7"] }, testMatch: /touch\.spec\.ts/ },
  ],
  webServer: [
    {
      command: `python -m uvicorn krinea_api.main:app --host 127.0.0.1 --port ${API_PORT}`,
      cwd: path.join(__dirname, "../api"),
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        KRINEA_ENV: "test",
        SECRET_KEY: KEY,
        DATABASE_URL: `sqlite:///${path.join(data, "krinea.db")}`,
        DATA_DIR: path.join(data, "files"),
        BASE_URL: `http://127.0.0.1:${WEB_PORT}`,
        INLINE_JOBS: "1",
        EMAIL_PROVIDER: "console",
        AUDIENCE_STATS: "0",
        ANTHROPIC_API_KEY: "",
        GEMINI_API_KEY: "",
        DEEPSEEK_API_KEY: "",
      },
    },
    {
      // The standalone server of the Dockerfile, with the static files beside it as there.
      command: "cp -R .next/static .next/standalone/.next/ && cp -R public .next/standalone/ && node .next/standalone/server.js",
      url: `http://127.0.0.1:${WEB_PORT}/fr`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        HOSTNAME: "127.0.0.1", PORT: String(WEB_PORT),
        API_URL: `http://127.0.0.1:${API_PORT}`, PROXY_KEY: KEY, NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
