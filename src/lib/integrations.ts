import {createHash,randomBytes,randomUUID} from "node:crypto";
import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";
import {createOrderRequest,type CreateOrderRequestInput} from "./order-requests.ts";

const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
const PREFIX="rpos_int_";

export async function listIntegrationCredentials(user:SessionUser){
  const c=await db();
  return (await c.execute({sql:`SELECT id,name,created_at,last_used_at,revoked_at FROM integration_credentials WHERE tenant_id=? AND location_id=? ORDER BY created_at DESC`,args:[user.tenantId,user.locationId]})).rows;
}

export async function createIntegrationCredential(user:SessionUser,name:string){
  const c=await db(),id=randomUUID(),token=`${PREFIX}${randomBytes(32).toString("base64url")}`,now=new Date().toISOString();
  try{await c.batch([
    {sql:"INSERT INTO integration_credentials VALUES(?,?,?,?,?,?,?,?,?)",args:[id,user.tenantId,user.locationId,name,digest(token),user.id,now,null,null]},
    {sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"integration.credential_created","integration_credential",id,randomUUID(),"success",JSON.stringify({name,locationId:user.locationId}),now]}
  ],"write");}catch(error){if(error instanceof Error&&/UNIQUE constraint/.test(error.message))throw Object.assign(new Error("An active or revoked credential already uses this name"),{status:409});throw error;}
  return {id,name,token,created_at:now,last_used_at:null,revoked_at:null};
}

export async function revokeIntegrationCredential(user:SessionUser,id:string){
  const c=await db(),now=new Date().toISOString();
  await c.batch([
    {sql:"UPDATE integration_credentials SET revoked_at=? WHERE id=? AND tenant_id=? AND location_id=? AND revoked_at IS NULL",args:[now,id,user.tenantId,user.locationId],expectedChanges:1},
    {sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"integration.credential_revoked","integration_credential",id,randomUUID(),"success",JSON.stringify({locationId:user.locationId}),now]}
  ],"write");
  return {id,revoked_at:now};
}

export async function ingestOrderRequest(token:string,input:CreateOrderRequestInput){
  if(!token.startsWith(PREFIX))throw Object.assign(new Error("Integration credential is invalid"),{status:401});
  const c=await db(),row=(await c.execute({sql:"SELECT * FROM integration_credentials WHERE token_hash=? AND revoked_at IS NULL",args:[digest(token)]})).rows[0];
  if(!row)throw Object.assign(new Error("Integration credential is invalid or revoked"),{status:401});
  const principal:SessionUser={id:String(row.created_by),tenantId:String(row.tenant_id),name:"Integration adapter",email:"integration@local.invalid",role:"Integration",permissions:[],companyId:"",locationId:String(row.location_id)};
  const result=await createOrderRequest(principal,input);
  await c.execute({sql:"UPDATE integration_credentials SET last_used_at=? WHERE id=? AND token_hash=? AND revoked_at IS NULL",args:[new Date().toISOString(),row.id,digest(token)]});
  return result;
}
