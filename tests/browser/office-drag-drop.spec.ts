import {expect,test} from "@playwright/test";

test("administrator can reorder presentation slides with drag and drop",async({page})=>{
  await page.goto("/login");
  await page.getByLabel("Email address").fill("admin@rpos.local");
  await page.getByLabel("Password", { exact: true }).fill("RposDemo!2026");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.waitForURL("**/erp");
  await page.goto("/erp/office");
  await page.getByRole("button",{name:"New Presentation"}).click();
  await expect(page.getByLabel("Slide 1 title")).toHaveValue("Business update");
  await page.getByLabel("Drag slide 1").dragTo(page.getByLabel("Slide 2 title"));
  await expect(page.getByLabel("Slide 1 title")).toHaveValue("Next steps");
  await expect(page.getByLabel("Slide 2 title")).toHaveValue("Business update");
  await page.getByRole("button",{name:"Save"}).click();
  await expect(page.getByRole("status")).toHaveText("Saved safely.");
});
