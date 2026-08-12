import {randomUUID} from "node:crypto";
import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export type OrderRequestChannel="manual"|"email"|"whatsapp"|"telegram";
export type OrderRequestStatus="new"|"reviewing"|"accepted"|"declined";
export type CreateOrderRequestInput={customerId?:string|null;channel:OrderRequestChannel;externalReference?:string|null;contactName:string;contactValue?:string|null;requestText:string};

export async function listOrderRequests(user:SessionUser){
  const c=await db();
  return (await c.execute({sql:`SELECT r.id,r.channel,r.external_reference,r.contact_name,r.contact_value,r.request_text,r.status,r.assigned_to,r.created_at,r.updated_at,c.display_name customer_name
    FROM order_requests r LEFT JOIN customers c ON c.id=r.customer_id AND c.tenant_id=r.tenant_id
    WHERE r.tenant_id=? AND r.location_id=? ORDER BY CASE r.status WHEN 'new' THEN 0 WHEN 'reviewing' THEN 1 WHEN 'accepted' THEN 2 ELSE 3 END,r.created_at DESC`,args:[user.tenantId,user.locationId]})).rows;
}

export async function createOrderRequest(user:SessionUser,input:CreateOrderRequestInput){
  const c=await db(),id=randomUUID(),now=new Date().toISOString();
  if(input.customerId){const customer=(await c.execute({sql:"SELECT 1 FROM customers WHERE id=? AND tenant_id=? AND status='active'",args:[input.customerId,user.tenantId]})).rows[0];if(!customer)throw Object.assign(new Error("Customer is not available in this workspace"),{status:400});}
  try{await c.batch([
    {sql:"INSERT INTO order_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",args:[id,user.tenantId,user.locationId,input.customerId??null,input.channel,input.externalReference??null,input.contactName,input.contactValue??null,input.requestText,"new",null,user.id,now,now]},
    {sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"order_request.created","order_request",id,randomUUID(),"success",JSON.stringify({channel:input.channel,locationId:user.locationId,hasExternalReference:Boolean(input.externalReference),customerId:input.customerId??null}),now]}
  ],"write");}catch(error){if(error instanceof Error&&/UNIQUE constraint/.test(error.message))throw Object.assign(new Error("This channel request was already imported"),{status:409});throw error;}
  return {id,channel:input.channel,external_reference:input.externalReference??null,contact_name:input.contactName,contact_value:input.contactValue??null,request_text:input.requestText,status:"new",assigned_to:null,customer_name:null,created_at:now,updated_at:now};
}

export async function updateOrderRequest(user:SessionUser,id:string,status:OrderRequestStatus){
  const c=await db(),row=(await c.execute({sql:"SELECT status FROM order_requests WHERE id=? AND tenant_id=? AND location_id=?",args:[id,user.tenantId,user.locationId]})).rows[0];
  if(!row)throw Object.assign(new Error("Order request was not found"),{status:404});
  if(row.status===status)return {id,status,assignedTo:status==="reviewing"?user.id:null};
  if((row.status==="accepted"||row.status==="declined")&&status!==row.status)throw Object.assign(new Error("Completed requests cannot be reopened"),{status:409});
  const now=new Date().toISOString(),assigned=status==="reviewing"?user.id:null;
  await c.batch([
    {sql:"UPDATE order_requests SET status=?,assigned_to=?,updated_at=? WHERE id=? AND tenant_id=? AND location_id=? AND status=?",args:[status,assigned,now,id,user.tenantId,user.locationId,row.status],expectedChanges:1},
    {sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"order_request.status_changed","order_request",id,randomUUID(),"success",JSON.stringify({from:row.status,to:status,locationId:user.locationId}),now]}
  ],"write");
  return {id,status,assignedTo:assigned};
}
