import { defineConfig } from "@playwright/test";

const port = 31877;
const managedBrowser = process.env.PLAYWRIGHT_EXECUTABLE_PATH;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: "line",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "retain-on-failure",
    // Playwright's bundled browser is version-matched to the test runner.
    // A managed executable remains supported, but an arbitrary system Chrome
    // can be incompatible with Playwright and abort before creating a page.
    launchOptions: managedBrowser ? { executablePath: managedBrowser } : undefined,
  },
  webServer: {
    command: `RPOS_SEED_INDUSTRY_DEMOS=1 npm run build && mkdir -p .next-browser-test/standalone/.next-browser-test && cp -R .next-browser-test/static .next-browser-test/standalone/.next-browser-test/static && RPOS_SEED_INDUSTRY_DEMOS=1 HOSTNAME=127.0.0.1 PORT=${port} node .next-browser-test/standalone/server.js`,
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
