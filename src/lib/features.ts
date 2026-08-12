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
] as const;
export type FeatureKey=(typeof FEATURE_CATALOG)[number]["key"];
const keys=new Set<string>(FEATURE_CATALOG.map(item=>item.key));
export function isFeatureKey(value:string):value is FeatureKey{return keys.has(value);}

export async function tenantAccess(user:SessionUser){
  const c=await db();let subscription=(await c.execute({sql:"SELECT plan_name,status,seat_limit,current_period_end FROM tenant_subscriptions WHERE tenant_id=?",args:[user.tenantId]})).rows[0];
  if(!subscription){await c.execute({sql:"INSERT INTO tenant_subscriptions(tenant_id,plan_name,status,seat_limit,current_period_end,updated_at) SELECT id,'Business','active',25,NULL,? FROM tenants WHERE id=?",args:[new Date().toISOString(),user.tenantId]});subscription=(await c.execute({sql:"SELECT plan_name,status,seat_limit,current_period_end FROM tenant_subscriptions WHERE tenant_id=?",args:[user.tenantId]})).rows[0];}
  const enabledRows=(await c.execute({sql:"SELECT feature_key FROM tenant_features WHERE tenant_id=? AND enabled=1",args:[user.tenantId]})).rows;
  const configured=Number((await c.execute({sql:"SELECT count(*) count FROM tenant_features WHERE tenant_id=?",args:[user.tenantId]})).rows[0].count)>0;
  const activeUsers=Number((await c.execute({sql:"SELECT count(*) count FROM users WHERE tenant_id=? AND active=1",args:[user.tenantId]})).rows[0].count);
  return {subscription:{planName:String(subscription?.plan_name??"Unconfigured"),status:String(subscription?.status??"suspended"),seatLimit:Number(subscription?.seat_limit??0),currentPeriodEnd:subscription?.current_period_end?String(subscription.current_period_end):null,activeUsers},enabledFeatures:configured?enabledRows.map(row=>String(row.feature_key)).filter(isFeatureKey):FEATURE_CATALOG.map(item=>item.key)};
}

export async function requireFeature(user:SessionUser,key:FeatureKey){const access=await tenantAccess(user);if(!["active","trial"].includes(access.subscription.status))throw Object.assign(new Error("Subscription is not active"),{status:402});if(!access.enabledFeatures.includes(key))throw Object.assign(new Error("This feature is not included for this business"),{status:403});return user;}

export async function requireFeaturePage(user:SessionUser,key:FeatureKey){
  try{return await requireFeature(user,key)}catch(error){
    const status=(error as {status?:number}).status;
    if(status===402||status===403){const {redirect}=await import("next/navigation");redirect(`/erp?access=${status===402?"subscription":"feature"}`)}
    throw error;
  }
}

export async function updateTenantAccess(user:SessionUser,input:{seatLimit:number;planName:string;status:"trial"|"active"|"past_due"|"suspended"|"cancelled";enabledFeatures:FeatureKey[]}){
  if(!user.isPlatformAdmin)throw Object.assign(new Error("Platform administrator access required"),{status:403});
  const c=await db(),now=new Date().toISOString(),enabled=new Set(input.enabledFeatures),activeUsers=Number((await c.execute({sql:"SELECT count(*) count FROM users WHERE tenant_id=? AND active=1",args:[user.tenantId]})).rows[0].count);
  if(input.seatLimit<activeUsers)throw Object.assign(new Error(`Seat limit cannot be below ${activeUsers} active users`),{status:409});
  await c.batch([
    {sql:"INSERT INTO tenant_subscriptions(tenant_id,plan_name,status,seat_limit,current_period_end,updated_at) VALUES(?,?,?,?,NULL,?) ON CONFLICT(tenant_id) DO UPDATE SET plan_name=excluded.plan_name,status=excluded.status,seat_limit=excluded.seat_limit,updated_at=excluded.updated_at",args:[user.tenantId,input.planName,input.status,input.seatLimit,now]},
    ...FEATURE_CATALOG.map(feature=>({sql:"INSERT INTO tenant_features(tenant_id,feature_key,enabled,updated_by,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(tenant_id,feature_key) DO UPDATE SET enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=excluded.updated_at",args:[user.tenantId,feature.key,enabled.has(feature.key)?1:0,user.id,now]})),
    {sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"subscription.access_updated","tenant",user.tenantId,randomUUID(),"success",JSON.stringify({planName:input.planName,status:input.status,seatLimit:input.seatLimit,enabledFeatures:[...enabled]}),now]}
  ],"write");
  return tenantAccess(user);
}
