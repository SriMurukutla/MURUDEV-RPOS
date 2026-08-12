import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {db,resetForTests} from "../src/lib/db.ts";
import type {SessionUser} from "../src/lib/domain.ts";
import {createOrderRequest} from "../src/lib/order-requests.ts";
import {checkout,openShift} from "../src/lib/operations.ts";
import {createSalesOrder,getSalesOrderForCheckout} from "../src/lib/sales-orders.ts";

const user:SessionUser={id:"user-admin",tenantId:"tenant-demo",name:"Admin",email:"admin@local",role:"Administrator",permissions:["customers.manage","register.manage","pos.sell"],companyId:"company-main",locationId:"location-downtown"};

test("confirmed sales orders load into POS and fulfill exactly once",async()=>{const dir=await mkdtemp(join(tmpdir(),"rpos-order-fulfillment-"));process.env.DATABASE_URL=`file:${join(dir,"db")}`;await resetForTests();try{const request=await createOrderRequest(user,{channel:"manual",contactName:"Rae",requestText:"One latte"}),order=await createSalesOrder(user,{orderRequestId:request.id,lines:[{itemId:"item-1",quantity:1}]});assert.deepEqual(await getSalesOrderForCheckout(user,order.id),{id:order.id,orderNumber:order.order_number,customerId:null,lines:[{itemId:"item-1",quantity:1}]});assert.equal(await getSalesOrderForCheckout({...user,locationId:"location-other"},order.id),null);await openShift(user,0);const input={idempotencyKey:"order-sale-001",salesOrderId:order.id,customerId:null,payments:[{method:"cash" as const,amountCents:700}],lines:[{itemId:"item-1",quantity:1}]},sale=await checkout(user,input),replay=await checkout(user,input),c=await db();assert.equal(replay.saleId,sale.saleId);assert.equal((await c.execute({sql:"SELECT status FROM sales_orders WHERE id=?",args:[order.id]})).rows[0].status,"fulfilled");assert.equal((await c.execute({sql:"SELECT sales_order_id FROM sales WHERE id=?",args:[sale.saleId]})).rows[0].sales_order_id,order.id);await assert.rejects(checkout(user,{...input,idempotencyKey:"order-sale-002"}),/already been fulfilled/);}finally{await resetForTests();await rm(dir,{recursive:true,force:true});}});
