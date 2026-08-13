import assert from "node:assert/strict";import test from "node:test";import {getReceiptTemplate,receiptTemplates} from "../src/lib/receipt-templates.ts";
test("receipt designer provides fifteen unique organized templates",()=>{assert.equal(receiptTemplates.length,15);assert.equal(new Set(receiptTemplates.map(x=>x.id)).size,15);assert.ok(receiptTemplates.every(x=>x.name&&x.description&&x.bestFor&&x.className))});
test("receipt templates cover thermal and full-page printing",()=>{assert.ok(receiptTemplates.some(x=>x.paper==="58mm"));assert.ok(receiptTemplates.some(x=>x.paper==="80mm"));assert.ok(receiptTemplates.some(x=>x.paper==="letter"))});
test("unknown receipt template safely falls back to classic",()=>{assert.equal(getReceiptTemplate("missing").id,"classic")});
