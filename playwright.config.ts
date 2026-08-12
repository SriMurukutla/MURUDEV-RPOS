import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

const port = 31877;
const managedBrowser = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
const systemBrowserCandidates = process.platform === "darwin"
  ? [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    ]
  : [];
const executablePath = managedBrowser ?? systemBrowserCandidates.find(existsSync);

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: "line",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  webServer: {
    command: `npm run build && HOSTNAME=127.0.0.1 PORT=${port} node .next-browser-test/standalone/server.js`,
    url: `http://127.0.0.1:${port}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: "file:data/rpos-browser-test.db",
      RPOS_NEXT_DIST_DIR: ".next-browser-test",
      SESSION_SECRET: "browser-test-only-session-secret-value",
    },
  },
});
