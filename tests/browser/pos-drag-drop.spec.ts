import { expect, test } from "@playwright/test";

test("cashier can drag a product into the current sale", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("admin@rpos.local");
  await page.getByLabel("Password", { exact: true }).fill("RposDemo!2026");
  await Promise.all([
    page.waitForURL(/\/erp$/),
    page.locator('button[type="submit"]').click(),
  ]);

  await page.goto("/erp/pos");
  const openShift = page.getByRole("button", {
    name: "Open shift with $100.00",
  });
  if (await openShift.isVisible()) {
    await openShift.click();
    await expect(page.getByText("Shift open", { exact: false })).toBeVisible();
  }
  const product = page.locator(".product-card:not(:disabled)").first();
  const sale = page.getByLabel("Current sale drop area");
  const productName = (await product.locator("b").textContent())?.trim();

  expect(productName).toBeTruthy();
  await product.dragTo(sale);

  await expect(sale.locator(".cart-line")).toHaveCount(1);
  await expect(sale.locator(".cart-line b")).toHaveText(productName!);
  await expect(sale.getByText("1 items")).toBeVisible();
  await expect(sale.getByRole("button", { name: /Take payment/ })).toBeEnabled();
});
