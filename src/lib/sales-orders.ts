import {randomUUID} from "node:crypto";
import {db,type Statement} from "./db.ts";
import {calculateLine,type SessionUser} from "./domain.ts";

export type SalesOrderLineInput={itemId:string;quantity:number};

export async function listSalesOrders(user:SessionUser){
  const c=await db();
  return (await c.execute({sql:`SELECT o.id,o.order_number,o.status,o.subtotal_cents,o.tax_cents,o.total_cents,o.note,o.order_request_id,o.created_at,c.display_name customer_name,count(l.id) line_count
    FROM sales_orders o LEFT JOIN customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id LEFT JOIN sales_order_lines l ON l.sales_order_id=o.id AND l.tenant_id=o.tenant_id
    WHERE o.tenant_id=? AND o.location_id=? GROUP BY o.id ORDER BY o.created_at DESC`,args:[user.tenantId,user.locationId]})).rows;
}

export async function getSalesOrderForCheckout(user:SessionUser,id:string){
  const c=await db(),order=(await c.execute({sql:"SELECT id,order_number,status,customer_id FROM sales_orders WHERE id=? AND tenant_id=? AND location_id=?",args:[id,user.tenantId,user.locationId]})).rows[0];
  if(!order||order.status!=="confirmed")return null;
  const lines=(await c.execute({sql:"SELECT item_id itemId,quantity FROM sales_order_lines WHERE tenant_id=? AND sales_order_id=? ORDER BY id",args:[user.tenantId,id]})).rows.map(line=>({itemId:String(line.itemId),quantity:Number(line.quantity)}));
  return {id:String(order.id),orderNumber:String(order.order_number),customerId:order.customer_id?String(order.customer_id):null,lines};
}

export async function createSalesOrder(user:SessionUser,input:{orderRequestId:string;customerId?:string|null;note?:string;lines:SalesOrderLineInput[]}){
  const c=await db(),request=(await c.execute({sql:"SELECT id,status,customer_id FROM order_requests WHERE id=? AND tenant_id=? AND location_id=?",args:[input.orderRequestId,user.tenantId,user.locationId]})).rows[0];
  if(!request)throw Object.assign(new Error("Order request was not found"),{status:404});
  if(request.status==="declined")throw Object.assign(new Error("A declined request cannot become an order"),{status:409});
  const customerId=input.customerId||String(request.customer_id??"")||null;
  if(customerId&&!((await c.execute({sql:"SELECT 1 FROM customers WHERE id=? AND tenant_id=? AND status='active'",args:[customerId,user.tenantId]})).rows[0]))throw Object.assign(new Error("Customer is not available in this workspace"),{status:400});
  const grouped=new Map<string,number>();for(const line of input.lines)grouped.set(line.itemId,(grouped.get(line.itemId)??0)+line.quantity);
  const lines:Array<{id:string;name:string;sku:string;price_cents:number;quantity:number;subtotalCents:number;taxCents:number;totalCents:number}>=[];for(const [itemId,quantity] of grouped){const item=(await c.execute({sql:`SELECT i.id,i.name,i.sku,i.price_cents,COALESCE(t.rate_bps,i.tax_bps) tax_bps FROM items i LEFT JOIN tax_profiles t ON t.id=i.tax_profile_id AND t.tenant_id=i.tenant_id AND t.active=1 WHERE i.id=? AND i.tenant_id=? AND i.active=1`,args:[itemId,user.tenantId]})).rows[0];if(!item)throw Object.assign(new Error("An order item is unavailable"),{status:400});lines.push({id:String(item.id),name:String(item.name),sku:String(item.sku),price_cents:Number(item.price_cents),quantity,...calculateLine(Number(item.price_cents),quantity,Number(item.tax_bps))});}
  const subtotal=lines.reduce((sum,line)=>sum+line.subtotalCents,0),tax=lines.reduce((sum,line)=>sum+line.taxCents,0),total=subtotal+tax,id=randomUUID(),now=new Date().toISOString(),orderNumber=`SO-${now.slice(2,10).replaceAll("-","")}-${id.slice(0,6).toUpperCase()}`;
  const statements:Statement[]=[{sql:"INSERT INTO sales_orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",args:[id,user.tenantId,user.locationId,customerId,input.orderRequestId,orderNumber,"confirmed",subtotal,tax,total,input.note?.trim()??"",user.id,now,now]},{sql:"UPDATE order_requests SET status='accepted',assigned_to=NULL,updated_at=? WHERE id=? AND tenant_id=? AND location_id=? AND status!='declined'",args:[now,input.orderRequestId,user.tenantId,user.locationId],expectedChanges:1}];
  for(const line of lines)statements.push({sql:"INSERT INTO sales_order_lines VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,id,line.id,line.name,line.sku,line.quantity,line.price_cents,line.taxCents,line.totalCents]});
  statements.push({sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"sales_order.created","sales_order",id,randomUUID(),"success",JSON.stringify({orderRequestId:input.orderRequestId,orderNumber,lineCount:lines.length,totalCents:total,locationId:user.locationId}),now]});
  try{await c.batch(statements,"write");}catch(error){if(error instanceof Error&&/UNIQUE constraint/.test(error.message))throw Object.assign(new Error("This request already has a sales order"),{status:409});throw error;}
  return {id,order_number:orderNumber,status:"confirmed",subtotal_cents:subtotal,tax_cents:tax,total_cents:total,note:input.note?.trim()??"",order_request_id:input.orderRequestId,customer_name:null,line_count:lines.length,created_at:now};
}
