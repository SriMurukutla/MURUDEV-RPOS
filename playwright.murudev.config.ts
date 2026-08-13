import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.config";

// Keep mission validation production-like. Running `next dev` here creates a
// large filesystem watcher and shares mutable compiler output with the test
// runner, which can exhaust file descriptors. Build into the isolated dist
// directory supplied by the base config, then use Next's supported standalone
// production server.
const inheritedWebServer = Array.isArray(baseConfig.webServer)
  ? {}
  : (baseConfig.webServer ?? {});
const validationPort = 31878;

export default defineConfig({
  ...baseConfig,
  use: {
    ...(baseConfig.use ?? {}),
    baseURL: `http://127.0.0.1:${validationPort}`,
  },
  webServer: {
    ...inheritedWebServer,
    command: `RPOS_SEED_INDUSTRY_DEMOS=1 npm run build && mkdir -p .next-browser-test/standalone/.next-browser-test && cp -R .next-browser-test/static .next-browser-test/standalone/.next-browser-test/static && RPOS_SEED_INDUSTRY_DEMOS=1 HOSTNAME=127.0.0.1 PORT=${validationPort} node .next-browser-test/standalone/server.js`,
    url: `http://127.0.0.1:${validationPort}/login`,
    reuseExistingServer: false,
    // The managed workspace filesystem can make a clean production build take
    // longer than Playwright's default two minutes. Readiness is still proven
    // by the authenticated application URL; allow the supported build to end.
    timeout: 300_000,
  },
});
