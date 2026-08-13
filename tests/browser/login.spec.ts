import { expect, test } from "@playwright/test";

test("login is interactive, reports errors, establishes a session, and logs out", async ({ page }) => {
  let delayNextLogin = true;
  await page.route("**/api/auth/login", async (route) => {
    if (delayNextLogin) {
      delayNextLogin = false;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    await route.continue();
  });

  await page.goto("/login");

  const email = page.getByLabel("Email address");
  const password = page.getByLabel("Password", { exact: true });
  const submit = page.locator('button[type="submit"]');

  await expect(submit).toBeEnabled();
  await password.fill("incorrect-password");
  await submit.click();
  await expect(
    page.locator('.login-form [role="alert"]')
  ).toContainText("incorrect or expired", { timeout: 15_000 });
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

test("industry demo selector fills a tenant login when demo seeding is enabled", async ({page})=>{
  await page.goto("/login");
  const selector=page.getByLabel("Explore an industry workspace");
  await expect(selector).toBeVisible();
  await selector.selectOption("electronics@rpos.local");
  await expect(page.getByLabel("Email address")).toHaveValue("electronics@rpos.local");
  await expect(page.getByLabel("Password",{exact:true})).toHaveValue("RposDemo!2026");
});
