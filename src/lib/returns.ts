import {randomUUID} from "node:crypto";
import {postingStatements} from "./accounting.ts";
import {db,type Statement} from "./db.ts";
import type {SessionUser,TenderMethod} from "./domain.ts";

export type ReturnInput={idempotencyKey:string;saleId:string;reason:string;method:TenderMethod;reference?:string|null;lines:Array<{saleLineId:string;quantity:number}>};

export async function listReturnableSales(u:SessionUser):Promise<Array<Record<string,any>&{id:string;lines:Record<string,any>[]}>>{
  const c=await db(),sales=(await c.execute({sql:`SELECT s.id,s.receipt_number,s.created_at,s.total_cents,c.display_name customer_name FROM sales s LEFT JOIN customers c ON c.id=s.customer_id AND c.tenant_id=s.tenant_id WHERE s.tenant_id=? AND s.location_id=? ORDER BY s.created_at DESC LIMIT 50`,args:[u.tenantId,u.locationId]})).rows;
  const result=[];
  for(const sale of sales){
    const lines=(await c.execute({sql:`SELECT l.id,l.item_id,l.name,l.sku,l.quantity,l.unit_price_cents,l.tax_cents,l.total_cents,COALESCE((SELECT SUM(rl.quantity) FROM sale_return_lines rl JOIN sale_returns r ON r.id=rl.return_id AND r.tenant_id=rl.tenant_id WHERE rl.tenant_id=? AND r.sale_id=? AND rl.sale_line_id=l.id),0) returned_quantity FROM sale_lines l WHERE l.sale_id=? ORDER BY rowid`,args:[u.tenantId,sale.id,sale.id]})).rows;
    result.push({...sale,id:String(sale.id),lines});
  }
  return result;
}

export async function createReturn(u:SessionUser,input:ReturnInput){
  const c=await db(),prior=(await c.execute({sql:"SELECT id FROM sale_returns WHERE tenant_id=? AND idempotency_key=?",args:[u.tenantId,input.idempotencyKey]})).rows[0];
  if(prior)return getReturn(u,String(prior.id));
  const sale=(await c.execute({sql:"SELECT id,shift_id FROM sales WHERE id=? AND tenant_id=? AND location_id=?",args:[input.saleId,u.tenantId,u.locationId]})).rows[0];
  if(!sale)throw Object.assign(new Error("Sale is not available at this location"),{status:404});
  const grouped=new Map<string,number>();for(const line of input.lines)grouped.set(line.saleLineId,(grouped.get(line.saleLineId)??0)+line.quantity);
  const lines:Array<Record<string,any>&{quantity:number;subtotal:number;tax:number;total:number}>=[];
  for(const [saleLineId,quantity] of grouped){
    const line=(await c.execute({sql:`SELECT l.*,COALESCE((SELECT SUM(rl.quantity) FROM sale_return_lines rl JOIN sale_returns r ON r.id=rl.return_id AND r.tenant_id=rl.tenant_id WHERE rl.tenant_id=? AND r.sale_id=? AND rl.sale_line_id=l.id),0) returned_quantity FROM sale_lines l WHERE l.id=? AND l.sale_id=?`,args:[u.tenantId,input.saleId,saleLineId,input.saleId]})).rows[0];
    if(!line)throw Object.assign(new Error("A return item does not belong to this sale"),{status:400});
    if(quantity<1||quantity>Number(line.quantity)-Number(line.returned_quantity))throw Object.assign(new Error(`${line.name} does not have that many units available to return`),{status:409});
    const subtotal=Math.round(Number(line.unit_price_cents)*quantity),tax=Math.round(Number(line.tax_cents)*quantity/Number(line.quantity));
    lines.push({...line,quantity,subtotal,tax,total:subtotal+tax});
  }
  if(!lines.length)throw Object.assign(new Error("Select at least one item to return"),{status:400});
  const subtotal=lines.reduce((n,l)=>n+l.subtotal,0),tax=lines.reduce((n,l)=>n+l.tax,0),total=subtotal+tax;
  const original=Number((await c.execute({sql:"SELECT COALESCE(SUM(amount_cents),0) amount FROM tenders WHERE tenant_id=? AND sale_id=? AND method=?",args:[u.tenantId,input.saleId,input.method]})).rows[0].amount),refunded=Number((await c.execute({sql:"SELECT COALESCE(SUM(amount_cents),0) amount FROM refunds WHERE tenant_id=? AND sale_id=? AND method=?",args:[u.tenantId,input.saleId,input.method]})).rows[0].amount);
  if(original-refunded<total)throw Object.assign(new Error(`The selected ${input.method.replace("_"," ")} tender has only ${(original-refunded)/100} available to refund`),{status:409});
  if(input.method==="card_manual"&&!input.reference?.trim())throw Object.assign(new Error("Enter the gateway refund reference"),{status:400});
  const now=new Date().toISOString(),returnId=randomUUID(),returnNumber=`RT-${now.slice(2,10).replaceAll("-","")}-${returnId.slice(0,6).toUpperCase()}`,statements:Statement[]=[{sql:"INSERT INTO sale_returns VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",args:[returnId,u.tenantId,u.locationId,input.saleId,returnNumber,input.idempotencyKey,input.reason,subtotal,tax,total,u.id,now]},{sql:"INSERT INTO refunds VALUES(?,?,?,?,?,?,?,?)",args:[randomUUID(),u.tenantId,returnId,input.saleId,input.method,total,input.reference?.trim()||null,now]}];
  for(const line of lines){const inventory=(await c.execute({sql:"SELECT on_hand,version FROM inventory WHERE tenant_id=? AND location_id=? AND item_id=?",args:[u.tenantId,u.locationId,line.item_id]})).rows[0];if(!inventory)throw Object.assign(new Error(`${line.name} inventory is unavailable`),{status:409});const balance=Number(inventory.on_hand)+line.quantity;statements.push({sql:"UPDATE inventory SET on_hand=?,version=version+1 WHERE tenant_id=? AND location_id=? AND item_id=? AND version=?",args:[balance,u.tenantId,u.locationId,line.item_id,inventory.version],expectedChanges:1},{sql:"INSERT INTO stock_ledger VALUES(?,?,?,?,?,?,?,?,?)",args:[randomUUID(),u.tenantId,u.locationId,line.item_id,null,line.quantity,balance,`return:${returnId}`,now]},{sql:"INSERT INTO sale_return_lines VALUES(?,?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),u.tenantId,returnId,line.id,line.item_id,line.name,line.sku,line.quantity,line.subtotal,line.tax,line.total]});}
  statements.push(...await postingStatements(u.tenantId,u.id,"sale_return",returnId,`Sale return ${returnNumber}`,[{accountCode:"4000",debitCents:subtotal,creditCents:0,memo:"Sales return"},...(tax?[{accountCode:"2200",debitCents:tax,creditCents:0,memo:"Sales tax reversed"}]:[]),{accountCode:input.method==="cash"?"1000":"1100",debitCents:0,creditCents:total,memo:`${input.method} refund`}],now),{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),u.tenantId,u.id,"sale.returned","sale_return",returnId,input.idempotencyKey,"success",JSON.stringify({saleId:input.saleId,returnNumber,totalCents:total,method:input.method,lineCount:lines.length}),now]});
  try{await c.batch(statements,"write");}catch(error){const retry=(await c.execute({sql:"SELECT id FROM sale_returns WHERE tenant_id=? AND idempotency_key=?",args:[u.tenantId,input.idempotencyKey]})).rows[0];if(retry)return getReturn(u,String(retry.id));throw error;}
  return getReturn(u,returnId);
}

async function getReturn(u:SessionUser,id:string):Promise<Record<string,any>&{id:string;total_cents:number;lines:Record<string,any>[]}>{const c=await db(),header=(await c.execute({sql:"SELECT r.*,f.method,f.provider_reference FROM sale_returns r JOIN refunds f ON f.return_id=r.id AND f.tenant_id=r.tenant_id WHERE r.id=? AND r.tenant_id=?",args:[id,u.tenantId]})).rows[0];if(!header)throw Object.assign(new Error("Return not found"),{status:404});return {...header,id:String(header.id),total_cents:Number(header.total_cents),lines:(await c.execute({sql:"SELECT name,sku,quantity,total_cents FROM sale_return_lines WHERE tenant_id=? AND return_id=? ORDER BY rowid",args:[u.tenantId,id]})).rows};}
