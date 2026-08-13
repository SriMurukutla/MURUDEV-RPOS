import {hash} from "bcryptjs";
import {randomUUID} from "node:crypto";
import {db} from "./db.ts";
import {tenantAccess} from "./features.ts";
import type {Permission,SessionUser} from "./domain.ts";

const rolePermissions:Record<string,Permission[]>={Administrator:["admin.manage","catalog.manage","inventory.manage","register.manage","pos.sell","customers.manage"],Manager:["catalog.manage","inventory.manage","register.manage","pos.sell","customers.manage"],Cashier:["register.manage","pos.sell","customers.manage"],Inventory:["catalog.manage","inventory.manage"]};
export const BUSINESS_ROLES=Object.keys(rolePermissions);
export type BusinessUser={id:string;name:string;email:string;role:string;active:boolean;created_at:string|null};

export async function listUsers(user:SessionUser):Promise<BusinessUser[]>{const c=await db();return (await c.execute({sql:"SELECT id,name,email,role,active,created_at FROM users WHERE tenant_id=? ORDER BY active DESC,name",args:[user.tenantId]})).rows.map(row=>({id:String(row.id),name:String(row.name),email:String(row.email),role:String(row.role),active:Boolean(row.active),created_at:row.created_at?String(row.created_at):null}));}

export async function createUser(user:SessionUser,input:{name:string;email:string;password:string;role:string}){
  if(!user.permissions.includes("admin.manage"))throw Object.assign(new Error("Administrator permission required"),{status:403});
  const permissions=rolePermissions[input.role];if(!permissions)throw Object.assign(new Error("Unknown business role"),{status:400});
  const c=await db(),entitlement=await tenantAccess(user),access=entitlement.subscription;
  if(!["active","trial"].includes(access.status))throw Object.assign(new Error("Subscription is not active"),{status:402});
  if(access.activeUsers>=access.seatLimit)throw Object.assign(new Error(`All ${access.seatLimit} purchased user seats are in use`),{status:409});
  const id=randomUUID(),now=new Date().toISOString(),passwordHash=await hash(input.password,12);
  try{await c.batch([{sql:"INSERT INTO users(id,tenant_id,email,password_hash,name,role,permissions,mfa_enabled,active,is_platform_admin,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM tenant_subscriptions s WHERE s.tenant_id=? AND s.status IN ('active','trial') AND s.seat_limit>(SELECT count(*) FROM users active_user WHERE active_user.tenant_id=s.tenant_id AND active_user.active=1))",args:[id,user.tenantId,input.email.toLowerCase(),passwordHash,input.name,input.role,JSON.stringify(permissions),0,1,0,now,user.tenantId],expectedChanges:1},{sql:"INSERT INTO user_location_access VALUES(?,?,?,?,?)",args:[user.tenantId,id,user.companyId,user.locationId,now]},{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"identity.user_created","user",id,randomUUID(),"success",JSON.stringify({email:input.email.toLowerCase(),role:input.role,locationId:user.locationId}),now]}],"write");}catch(error){if(String(error).includes("UNIQUE"))throw Object.assign(new Error("A user with this email already exists"),{status:409});if((error as {status?:number}).status===409)throw Object.assign(new Error(`All ${access.seatLimit} purchased user seats are in use`),{status:409});throw error;}
  return (await listUsers(user)).find(item=>String(item.id)===id)!;
}

export async function setUserActive(user:SessionUser,targetId:string,active:boolean){
  if(!user.permissions.includes("admin.manage"))throw Object.assign(new Error("Administrator permission required"),{status:403});if(targetId===user.id&&!active)throw Object.assign(new Error("You cannot deactivate your own account"),{status:409});
  const c=await db(),target=(await c.execute({sql:"SELECT id,active,is_platform_admin FROM users WHERE tenant_id=? AND id=?",args:[user.tenantId,targetId]})).rows[0];if(!target)throw Object.assign(new Error("User not found"),{status:404});if(Boolean(target.is_platform_admin)&&!active)throw Object.assign(new Error("Platform administrator cannot be deactivated here"),{status:403});
  let seatLimit=0;if(active&&!Boolean(target.active)){const access=(await c.execute({sql:"SELECT seat_limit,(SELECT count(*) FROM users WHERE tenant_id=? AND active=1) active_users FROM tenant_subscriptions WHERE tenant_id=?",args:[user.tenantId,user.tenantId]})).rows[0];seatLimit=Number(access?.seat_limit??0);if(!access||Number(access.active_users)>=seatLimit)throw Object.assign(new Error(`All ${seatLimit} purchased user seats are in use`),{status:409});}
  const now=new Date().toISOString(),update=active?{sql:"UPDATE users SET active=1 WHERE tenant_id=? AND id=? AND active=0 AND EXISTS (SELECT 1 FROM tenant_subscriptions s WHERE s.tenant_id=? AND s.status IN ('active','trial') AND s.seat_limit>(SELECT count(*) FROM users active_user WHERE active_user.tenant_id=s.tenant_id AND active_user.active=1))",args:[user.tenantId,targetId,user.tenantId],expectedChanges:1}:{sql:"UPDATE users SET active=0 WHERE tenant_id=? AND id=?",args:[user.tenantId,targetId],expectedChanges:1};
  try{await c.batch([update,{sql:"UPDATE sessions SET revoked_at=? WHERE tenant_id=? AND user_id=? AND revoked_at IS NULL",args:[now,user.tenantId,targetId]},{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,active?"identity.user_activated":"identity.user_deactivated","user",targetId,randomUUID(),"success","{}",now]}],"write");}catch(error){if(active&&(error as {status?:number}).status===409)throw Object.assign(new Error(`All ${seatLimit} purchased user seats are in use`),{status:409});throw error;}return {id:targetId,active};
}
