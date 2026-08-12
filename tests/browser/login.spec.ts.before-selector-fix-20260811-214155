import { expect, test } from "@playwright/test";

test("login is interactive, reports errors, establishes a session, and logs out", async ({ page }) => {
  await page.goto("/login");

  const email = page.getByLabel("Email address");
  const password = page.getByLabel("Password");
  const submit = page.getByRole("button", { name: "Sign in", exact: true });

  await expect(submit).toBeEnabled();
  await password.fill("incorrect-password");
  await submit.click();
  await expect(submit).toHaveText("Signing in…");
  await expect(page.getByRole("alert")).toContainText("incorrect or expired");
  await expect(submit).toBeEnabled();

  await email.fill("admin@rpos.local");
  await password.fill("RposDemo!2026");
  await Promise.all([
    page.waitForURL(/\/erp$/),
    submit.click(),
  ]);
  await expect(page).toHaveURL(/\/erp$/);
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();

  await page.goto("/login");
  await expect(page).toHaveURL(/\/erp$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/erp");
  await expect(page).toHaveURL(/\/login$/);
});
