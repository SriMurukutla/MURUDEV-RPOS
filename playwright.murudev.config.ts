import { defineConfig } from "@playwright/test";
import baseConfig from "./playwright.config";

const inheritedWebServer =
  Array.isArray(baseConfig.webServer)
    ? {}
    : (baseConfig.webServer ?? {});

export default defineConfig({
  ...baseConfig,

  use: {
    ...(baseConfig.use ?? {}),

    baseURL:
      "http://localhost:31877",
  },

  webServer: {
    ...inheritedWebServer,

    command:
      "npm run dev:playwright",

    url:
      "http://localhost:31877/login",

    reuseExistingServer:
      false,

    timeout:
      120000,
  },
});
