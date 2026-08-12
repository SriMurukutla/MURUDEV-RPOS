import { defineConfig } from "@playwright/test";

const port = 31877;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: "line",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    launchOptions: process.env.PLAYWRIGHT_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : undefined,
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
