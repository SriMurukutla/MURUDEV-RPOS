import {randomUUID} from "node:crypto";
import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export type CurrencyOption={code:string;name:string;symbol:string};
const names=new Intl.DisplayNames(["en"],{type:"currency"});
const codes=Intl.supportedValuesOf("currency");
export const currencies:CurrencyOption[]=codes.map(code=>({code,name:names.of(code)??code,symbol:new Intl.NumberFormat("en",{style:"currency",currency:code,currencyDisplay:"narrowSymbol"}).formatToParts(0).find(part=>part.type==="currency")?.value??code})).sort((a,b)=>a.name.localeCompare(b.name));
const supported=new Set(codes);
export function isCurrencyCode(value:string){return supported.has(value.toUpperCase());}
export async function companyCurrency(user:SessionUser){const row=(await (await db()).execute({sql:"SELECT currency FROM companies WHERE id=? AND tenant_id=?",args:[user.companyId,user.tenantId]})).rows[0];if(!row)throw Object.assign(new Error("Company not found in this workspace"),{status:404});return String(row.currency);}
export async function updateCompanyCurrency(user:SessionUser,currency:string){const code=currency.trim().toUpperCase();if(!isCurrencyCode(code))throw Object.assign(new Error("Select a valid ISO 4217 currency"),{status:400});const c=await db(),company=(await c.execute({sql:"SELECT currency FROM companies WHERE id=? AND tenant_id=?",args:[user.companyId,user.tenantId]})).rows[0];if(!company)throw Object.assign(new Error("Company not found in this workspace"),{status:404});const previous=String(company.currency);if(previous===code)return {currency:code,previousCurrency:previous,changed:false};const now=new Date().toISOString(),requestId=randomUUID();await c.batch([{sql:"UPDATE companies SET currency=? WHERE id=? AND tenant_id=?",args:[code,user.companyId,user.tenantId],expectedChanges:1},{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"company.currency_changed","company",user.companyId,requestId,"success",JSON.stringify({previousCurrency:previous,currency:code}),now]}],"write");return {currency:code,previousCurrency:previous,changed:true};}
