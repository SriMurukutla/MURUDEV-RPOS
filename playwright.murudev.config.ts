import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.config";

// Keep mission validation production-like. Running `next dev` here creates a
// large filesystem watcher and shares mutable compiler output with the test
// runner, which can exhaust file descriptors and make the browser suite delete
// the directory that the server is actively using. The base configuration
// builds into an isolated dist directory and serves the standalone artifact.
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
    command: `npm run build && mkdir -p .next-browser-test/standalone/.next-browser-test && cp -R .next-browser-test/static .next-browser-test/standalone/.next-browser-test/static && HOSTNAME=127.0.0.1 PORT=${validationPort} node .next-browser-test/standalone/server.js`,
    url: `http://127.0.0.1:${validationPort}/login`,
    reuseExistingServer: false,
  },
});
