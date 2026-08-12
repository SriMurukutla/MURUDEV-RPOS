import {expect,test} from "@playwright/test";

test("buyer can post a partial goods receipt from the purchase order",async({page})=>{
  test.setTimeout(60_000);
  await page.goto("/login");
  await page.getByLabel("Email address").fill("admin@rpos.local");
  await page.getByLabel("Password",{exact:true}).fill("RposDemo!2026");
  await Promise.all([page.waitForURL(/\/erp$/),page.locator('button[type="submit"]').click()]);
  await page.goto("/erp/procurement");

  const purchaseOrder=page.getByRole("button",{name:/Purchase order/});
  if(await purchaseOrder.isDisabled()){
    await page.getByRole("button",{name:"Supplier",exact:true}).click();
    await page.getByLabel("Name",{exact:true}).fill(`Receiving supplier ${Date.now()}`);
    await page.getByRole("button",{name:"Save supplier"}).click();
    await expect(purchaseOrder).toBeEnabled();
  }
  await purchaseOrder.click();
  const orderDialog=page.getByRole("dialog",{name:"Create purchase order"});
  await expect(orderDialog).toBeVisible();
  await orderDialog.getByRole("combobox",{name:"Supplier",exact:true}).selectOption({index:1});
  await orderDialog.getByLabel("Available products").getByRole("button").first().click();
  await orderDialog.getByLabel("Quantity 1").fill("2");
  await orderDialog.getByLabel("Unit cost 1").fill("1.25");
  await orderDialog.getByRole("button",{name:/Create order/}).click();
  await expect(orderDialog).not.toBeVisible();

  const receive=page.getByRole("button",{name:"Receive shipment"}).first();
  await expect(receive).toBeVisible();
  await receive.click();
  const dialog=page.getByRole("dialog",{name:/Receive PO-/});
  await expect(dialog.getByText("Record only quantities physically accepted.",{exact:false})).toBeVisible();
  const quantity=dialog.getByLabel(/Receive quantity for/).first();
  const maximum=Number(await quantity.getAttribute("max"));
  expect(maximum).toBeGreaterThan(0);
  await dialog.getByLabel(/Receive quantity for/).evaluateAll(inputs=>inputs.forEach(input=>{(input as HTMLInputElement).value="0";input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}))}));
  await quantity.fill("1");
  await dialog.getByLabel("Receiving / discrepancy note").fill("Browser partial receiving check");
  await dialog.getByRole("button",{name:"Post goods receipt"}).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("button",{name:"Receive shipment"}).first()).toBeVisible();
});
