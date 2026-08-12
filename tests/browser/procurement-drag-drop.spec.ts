import { expect, test } from "@playwright/test";

test("buyer can drag a catalog product into a purchase order", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email address").fill("admin@rpos.local");
  await page.getByLabel("Password", { exact: true }).fill("RposDemo!2026");
  await Promise.all([page.waitForURL(/\/erp$/), page.locator('button[type="submit"]').click()]);
  await page.goto("/erp/procurement");

  const purchaseOrder = page.getByRole("button", { name: /Purchase order/ });
  if (await purchaseOrder.isDisabled()) {
    await page.getByRole("button", { name: "Supplier", exact: true }).click();
    await page.getByLabel("Name", { exact: true }).fill(`Browser supplier ${Date.now()}`);
    await page.getByRole("button", { name: "Save supplier" }).click();
    await expect(purchaseOrder).toBeEnabled();
  }

  await purchaseOrder.click();
  const product = page.getByLabel("Available products").getByRole("button").first();
  const dropArea = page.getByLabel("Purchase order drop area");
  const productName = (await product.locator("b").textContent())?.trim();

  expect(productName).toBeTruthy();
  await product.dragTo(dropArea);
  await expect(dropArea.getByLabel("Product 1")).toContainText(productName!);
  await expect(product).toBeDisabled();
  await expect(dropArea.getByLabel("Quantity 1")).toHaveValue("1");
});
