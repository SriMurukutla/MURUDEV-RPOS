import { expect, test } from "@playwright/test";

test("client runtime loads bundles and hydrates", async ({ page }) => {
  const staticFailures: string[] = [];
  const consoleFailures: string[] = [];

  page.on("response", response => {
    if (
      response.url().includes("/_next/static/") &&
      response.status() >= 400
    ) {
      staticFailures.push(
        `${response.status()} ${response.url()}`
      );
    }
  });

  page.on("requestfailed", request => {
    if (request.url().includes("/_next/static/")) {
      staticFailures.push(
        `${request.failure()?.errorText ?? "FAILED"} ${request.url()}`
      );
    }
  });

  page.on("console", message => {
    if (
      message.type() === "error" &&
      /MIME type|ChunkLoadError/i.test(message.text())
    ) {
      consoleFailures.push(message.text());
    }
  });

  await page.goto("/login");

  const password =
    page.getByLabel("Password", { exact: true });

  await expect(password).toBeVisible();

  await password.fill("hydration-proof");

  await expect(password)
    .toHaveValue("hydration-proof");

  await page
    .getByRole("button", { name: "Show password" })
    .click();

  await expect(
    page.getByRole("button", { name: "Hide password" })
  ).toBeVisible();

  expect(
    staticFailures,
    "Next client assets must load"
  ).toEqual([]);

  expect(
    consoleFailures,
    "Browser bundle runtime must be clean"
  ).toEqual([]);
});
