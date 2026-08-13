import {session} from "@/lib/auth";
import {db} from "@/lib/db";
import {SecuritySettings} from "./security-settings";
import {TaxSettings} from "./tax-settings";
import {IntegrationSettings} from "./integration-settings";
import {listIntegrationCredentials} from "@/lib/integrations";
import {listPaymentConnectors} from "@/lib/payment-connectors";
import {PaymentSettings} from "./payment-settings";
import {FEATURE_CATALOG,listTenantAccess} from "@/lib/features";
import {SubscriptionSettings} from "./subscription-settings";
import {CurrencySettings} from "./currency-settings";
import {companyCurrency,currencies} from "@/lib/currency";

export default async function SettingsPage(){
  const user=(await session())!,c=await db();
  const mfaEnabled=!!(await c.execute({sql:"SELECT 1 FROM user_mfa WHERE tenant_id=? AND user_id=?",args:[user.tenantId,user.id]})).rows[0];
  const activeSessions=Number((await c.execute({sql:"SELECT count(*) count FROM sessions WHERE tenant_id=? AND user_id=? AND revoked_at IS NULL AND expires_at>?",args:[user.tenantId,user.id,new Date().toISOString()]})).rows[0].count),taxProfiles=(await c.execute({sql:"SELECT t.id,t.name,t.code,t.rate_bps,t.description,t.active,count(i.id) item_count FROM tax_profiles t LEFT JOIN items i ON i.tenant_id=t.tenant_id AND i.tax_profile_id=t.id AND i.active=1 WHERE t.tenant_id=? GROUP BY t.id ORDER BY t.active DESC,t.rate_bps,t.name",args:[user.tenantId]})).rows,canManage=user.permissions.includes("admin.manage"),currency=await companyCurrency(user);
  return <main className="page"><div className="page-heading"><div><span className="eyebrow">WORKSPACE</span><h1>Settings</h1><p>Subscription, currency, tax, payments, integrations, and security</p></div></div>{user.isPlatformAdmin&&<SubscriptionSettings initialTenants={await listTenantAccess(user)} catalog={FEATURE_CATALOG}/>} {canManage&&<CurrencySettings initialCurrency={currency} options={currencies}/>}<TaxSettings initialProfiles={taxProfiles as any} canManage={canManage}/>{canManage&&<PaymentSettings initialConnectors={await listPaymentConnectors(user,true) as never}/>} {canManage&&<IntegrationSettings initialCredentials={await listIntegrationCredentials(user) as never}/>}<SecuritySettings initialMfaEnabled={mfaEnabled} initialSessionCount={activeSessions}/></main>;
}
