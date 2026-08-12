import {randomUUID} from "node:crypto";
import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export const FEATURE_CATALOG=[
  {key:"pos",label:"Point of sale",description:"Checkout, registers, and shifts",path:"/erp/pos"},
  {key:"returns",label:"Returns & refunds",description:"Receipt-linked returns and tender refunds",path:"/erp/returns"},
  {key:"orders",label:"Order management",description:"Omnichannel requests and sales orders",path:"/erp/orders"},
  {key:"catalog",label:"Catalog",description:"Products, pricing, barcodes, and labels",path:"/erp/catalog"},
  {key:"inventory",label:"Inventory",description:"Stock balances, transfers, and adjustments",path:"/erp/inventory"},
  {key:"procurement",label:"Procurement",description:"Suppliers, purchase orders, and receiving",path:"/erp/procurement"},
  {key:"accounting",label:"Accounting",description:"Operational journals and finance views",path:"/erp/accounting"},
  {key:"customers",label:"Customers",description:"Customer profiles and sales history",path:"/erp/customers"},
  {key:"reports",label:"Reports",description:"Location-scoped operational reporting",path:"/erp/reports"},
  {key:"office",label:"Office workspace",description:"Native documents, spreadsheets, and presentations",path:"/erp/office"},
] as const;
export type FeatureKey=(typeof FEATURE_CATALOG)[number]["key"];
export type TenantAccessSummary=Awaited<ReturnType<typeof tenantAccess>> & {tenantId:string;tenantName:string};
const keys=new Set<string>(FEATURE_CATALOG.map(item=>item.key));
export function isFeatureKey(value:string):value is FeatureKey{return keys.has(value);}

export async function tenantAccess(user:SessionUser){
  return tenantAccessForTenant(user.tenantId);
}

async function tenantAccessForTenant(tenantId:string){
  const c=await db();let subscription=(await c.execute({sql:"SELECT plan_name,status,seat_limit,current_period_end FROM tenant_subscriptions WHERE tenant_id=?",args:[tenantId]})).rows[0];
  if(!subscription){await c.execute({sql:"INSERT INTO tenant_subscriptions(tenant_id,plan_name,status,seat_limit,current_period_end,updated_at) SELECT id,'Business','active',25,NULL,? FROM tenants WHERE id=?",args:[new Date().toISOString(),tenantId]});subscription=(await c.execute({sql:"SELECT plan_name,status,seat_limit,current_period_end FROM tenant_subscriptions WHERE tenant_id=?",args:[tenantId]})).rows[0];}
  const enabledRows=(await c.execute({sql:"SELECT feature_key FROM tenant_features WHERE tenant_id=? AND enabled=1",args:[tenantId]})).rows;
  const configured=Number((await c.execute({sql:"SELECT count(*) count FROM tenant_features WHERE tenant_id=?",args:[tenantId]})).rows[0].count)>0;
  const activeUsers=Number((await c.execute({sql:"SELECT count(*) count FROM users WHERE tenant_id=? AND active=1",args:[tenantId]})).rows[0].count);
  const configuredStatus=String(subscription?.status??"suspended"),currentPeriodEnd=subscription?.current_period_end?String(subscription.current_period_end):null;
  const status=["active","trial"].includes(configuredStatus)&&currentPeriodEnd&&currentPeriodEnd<=new Date().toISOString()?"expired":configuredStatus;
  return {subscription:{planName:String(subscription?.plan_name??"Unconfigured"),status,configuredStatus,seatLimit:Number(subscription?.seat_limit??0),currentPeriodEnd,activeUsers},enabledFeatures:configured?enabledRows.map(row=>String(row.feature_key)).filter(isFeatureKey):FEATURE_CATALOG.map(item=>item.key)};
}

export async function listTenantAccess(user:SessionUser):Promise<TenantAccessSummary[]>{
  if(!user.isPlatformAdmin)throw Object.assign(new Error("Platform administrator access required"),{status:403});
  const c=await db(),tenants=(await c.execute("SELECT id,name FROM tenants ORDER BY name,id")).rows;
  return Promise.all(tenants.map(async tenant=>({tenantId:String(tenant.id),tenantName:String(tenant.name),...await tenantAccessForTenant(String(tenant.id))})));
}

export async function requireFeature(user:SessionUser,key:FeatureKey){const access=await tenantAccess(user);if(!["active","trial"].includes(access.subscription.status))throw Object.assign(new Error("Subscription is not active"),{status:402});if(!access.enabledFeatures.includes(key))throw Object.assign(new Error("This feature is not included for this business"),{status:403});return user;}

export async function requireFeaturePage(user:SessionUser,key:FeatureKey){
  try{return await requireFeature(user,key)}catch(error){
    const status=(error as {status?:number}).status;
    if(status===402||status===403){const {redirect}=await import("next/navigation");redirect(`/erp?access=${status===402?"subscription":"feature"}`)}
    throw error;
  }
}

export async function updateTenantAccess(user:SessionUser,input:{tenantId?:string;seatLimit:number;planName:string;status:"trial"|"active"|"past_due"|"suspended"|"cancelled";currentPeriodEnd?:string|null;enabledFeatures:FeatureKey[]}){
  if(!user.isPlatformAdmin)throw Object.assign(new Error("Platform administrator access required"),{status:403});
  const c=await db(),tenantId=input.tenantId??user.tenantId,tenant=(await c.execute({sql:"SELECT id FROM tenants WHERE id=?",args:[tenantId]})).rows[0];
  if(!tenant)throw Object.assign(new Error("Business workspace not found"),{status:404});
  const now=new Date().toISOString(),enabled=new Set(input.enabledFeatures),activeUsers=Number((await c.execute({sql:"SELECT count(*) count FROM users WHERE tenant_id=? AND active=1",args:[tenantId]})).rows[0].count);
  if(input.seatLimit<activeUsers)throw Object.assign(new Error(`Seat limit cannot be below ${activeUsers} active users`),{status:409});
  await c.batch([
    {sql:"INSERT INTO tenant_subscriptions(tenant_id,plan_name,status,seat_limit,current_period_end,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET plan_name=excluded.plan_name,status=excluded.status,seat_limit=excluded.seat_limit,current_period_end=excluded.current_period_end,updated_at=excluded.updated_at",args:[tenantId,input.planName,input.status,input.seatLimit,input.currentPeriodEnd??null,now]},
    ...FEATURE_CATALOG.map(feature=>({sql:"INSERT INTO tenant_features(tenant_id,feature_key,enabled,updated_by,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(tenant_id,feature_key) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=excluded.updated_at",args:[tenantId,feature.key,enabled.has(feature.key)?1:0,user.id,now]})),
    {sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),tenantId,user.id,"subscription.access_updated","tenant",tenantId,randomUUID(),"success",JSON.stringify({platformActorTenantId:user.tenantId,planName:input.planName,status:input.status,currentPeriodEnd:input.currentPeriodEnd??null,seatLimit:input.seatLimit,enabledFeatures:[...enabled]}),now]}
  ],"write");
  return tenantAccessForTenant(tenantId);
}
