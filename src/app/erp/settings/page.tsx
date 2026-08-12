import {session} from "@/lib/auth";
import {db} from "@/lib/db";
import {SecuritySettings} from "./security-settings";

export default async function SettingsPage(){
  const user=(await session())!,c=await db();
  const mfaEnabled=!!(await c.execute({sql:"SELECT 1 FROM user_mfa WHERE tenant_id=? AND user_id=?",args:[user.tenantId,user.id]})).rows[0];
  const activeSessions=Number((await c.execute({sql:"SELECT count(*) count FROM sessions WHERE tenant_id=? AND user_id=? AND revoked_at IS NULL AND expires_at>?",args:[user.tenantId,user.id,new Date().toISOString()]})).rows[0].count);
  return <main className="page"><div className="page-heading"><div><span className="eyebrow">WORKSPACE</span><h1>Settings</h1><p>Account security and active session controls</p></div></div><SecuritySettings initialMfaEnabled={mfaEnabled} initialSessionCount={activeSessions}/></main>;
}
