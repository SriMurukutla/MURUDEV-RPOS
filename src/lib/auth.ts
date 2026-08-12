import {compare} from "bcryptjs";
import {createHash,randomBytes,randomUUID} from "node:crypto";
import {db} from "./db.ts";
import {verifyTotp} from "./mfa.ts";
import type {Permission,SessionUser} from "./domain.ts";

const COOKIE="rpos_session",LOGIN_WINDOW_MS=15*60*1000,MAX_LOGIN_FAILURES=5;
// Always perform a bcrypt comparison, including for unknown or ambiguous
// identities. This keeps the externally observable work similar and avoids
// selecting an arbitrary tenant when the same email exists in more than one.
const DUMMY_PASSWORD_HASH="$2b$12$C6UzMDM.H6dfI/f/IKcEe.5r9mRj7kAqRZ7QZ4YfNwY7jNQqQYw6K";
const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
export type OperatingScope={companyId:string;companyName:string;locationId:string;locationName:string};
export type LoginResult={status:"success";token:string}|{status:"mfa_required";challengeToken:string}|{status:"invalid"}|{status:"limited";retryAfterSeconds:number};

async function createSession(row:Record<string,unknown>,nowDate=new Date()){
  const c=await db(),token=randomBytes(32).toString("base64url"),now=nowDate.toISOString();
  // Operating scope is an authorization decision, not a UI preference. Start
  // only in a location explicitly assigned to this user and fail closed when
  // an account has no valid assignment.
  const scope=(await c.execute({sql:`SELECT a.company_id,a.location_id
    FROM user_location_access a
    JOIN companies co ON co.id=a.company_id AND co.tenant_id=a.tenant_id
    JOIN locations l ON l.id=a.location_id AND l.tenant_id=a.tenant_id AND l.company_id=a.company_id
    WHERE a.tenant_id=? AND a.user_id=?
    ORDER BY co.name,l.name,a.location_id LIMIT 1`,args:[String(row.tenant_id),String(row.id)]})).rows[0];
  if(!scope)throw Object.assign(new Error("Account has no authorized operating location"),{status:403});
  await c.batch([{sql:"INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?,?)",args:[randomUUID(),row.tenant_id,row.id,digest(token),scope.company_id,scope.location_id,new Date(nowDate.getTime()+8*3600e3).toISOString(),null,now]},{sql:"INSERT INTO login_events VALUES(?,?,?,?,?)",args:[randomUUID(),row.tenant_id,row.email,"success",now]}],"write");return token;
}

export async function login(email:string,password:string):Promise<LoginResult>{const c=await db(),normalized=email.trim().toLowerCase(),nowDate=new Date(),now=nowDate.toISOString(),since=new Date(nowDate.getTime()-LOGIN_WINDOW_MS).toISOString();const attempts=(await c.execute({sql:`SELECT count(*) failures,min(created_at) first_failure FROM login_events WHERE lower(email)=? AND outcome='denied' AND created_at>=? AND created_at>COALESCE((SELECT max(created_at) FROM login_events WHERE lower(email)=? AND outcome='success'),'')`,args:[normalized,since,normalized]})).rows[0],failures=Number(attempts.failures);if(failures>=MAX_LOGIN_FAILURES){const retryAfterSeconds=Math.max(1,Math.ceil((new Date(String(attempts.first_failure)).getTime()+LOGIN_WINDOW_MS-nowDate.getTime())/1000));await c.execute({sql:"INSERT INTO login_events VALUES(?,?,?,?,?)",args:[randomUUID(),null,normalized,"limited",now]});return {status:"limited",retryAfterSeconds};}const matches=(await c.execute({sql:"SELECT * FROM users WHERE lower(email)=? AND active=1 ORDER BY tenant_id LIMIT 2",args:[normalized]})).rows,row=matches.length===1?matches[0]:undefined,passwordMatches=await compare(password,row?String(row.password_hash):DUMMY_PASSWORD_HASH);if(!row||!passwordMatches){await c.execute({sql:"INSERT INTO login_events VALUES(?,?,?,?,?)",args:[randomUUID(),row?.tenant_id??null,normalized,"denied",now]});return {status:"invalid"};}if(Number(row.mfa_enabled)){const challengeToken=randomBytes(32).toString("base64url");await c.execute({sql:"INSERT INTO mfa_challenges VALUES(?,?,?,?,?,?,?,?)",args:[randomUUID(),row.tenant_id,row.id,digest(challengeToken),new Date(nowDate.getTime()+5*60_000).toISOString(),0,null,now]});return {status:"mfa_required",challengeToken};}return {status:"success",token:await createSession(row,nowDate)};}

export async function completeMfaLogin(challengeToken:string,code:string):Promise<LoginResult>{const c=await db(),now=new Date(),row=(await c.execute({sql:`SELECT ch.*,ch.id AS challenge_id,u.id AS id,u.email,m.secret,m.recovery_hashes FROM mfa_challenges ch JOIN users u ON u.id=ch.user_id AND u.tenant_id=ch.tenant_id JOIN user_mfa m ON m.user_id=ch.user_id AND m.tenant_id=ch.tenant_id WHERE ch.token_hash=? AND ch.used_at IS NULL`,args:[digest(challengeToken)]})).rows[0];if(!row||String(row.expires_at)<=now.toISOString()||Number(row.attempts)>=5)return {status:"invalid"};const normalized=code.trim().replaceAll("-","").toUpperCase(),hashes=JSON.parse(String(row.recovery_hashes)) as string[],recoveryIndex=hashes.indexOf(digest(normalized)),valid=verifyTotp(String(row.secret),normalized)||recoveryIndex>=0;if(!valid){await c.execute({sql:"UPDATE mfa_challenges SET attempts=attempts+1 WHERE id=? AND used_at IS NULL",args:[row.challenge_id]});return {status:"invalid"};}if(recoveryIndex>=0)hashes.splice(recoveryIndex,1);const usedAt=now.toISOString();await c.batch([{sql:"UPDATE mfa_challenges SET used_at=? WHERE id=? AND used_at IS NULL",args:[usedAt,row.challenge_id],expectedChanges:1},{sql:"UPDATE user_mfa SET recovery_hashes=? WHERE user_id=? AND tenant_id=?",args:[JSON.stringify(hashes),row.user_id,row.tenant_id]},{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),row.tenant_id,row.user_id,"identity.mfa_verified","user",row.user_id,randomUUID(),"success",JSON.stringify({method:recoveryIndex>=0?"recovery":"totp"}),usedAt]}],"write");return {status:"success",token:await createSession(row,now)};}

async function cookieStore(){return (await import("next/headers.js")).cookies();}
export async function setSessionCookie(token:string){(await cookieStore()).set(COOKIE,token,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:8*3600});}
export async function refreshSession(token:string){
  const c=await db(),nowDate=new Date(),now=nowDate.toISOString(),replacement=randomBytes(32).toString("base64url"),replacementHash=digest(replacement),expiresAt=new Date(nowDate.getTime()+8*3600e3).toISOString();
  const current=(await c.execute({sql:`SELECT s.id,s.tenant_id,s.user_id,s.company_id,s.location_id
    FROM sessions s
    JOIN users u ON u.id=s.user_id AND u.tenant_id=s.tenant_id AND u.active=1
    JOIN tenants t ON t.id=s.tenant_id AND t.status='active'
    JOIN companies co ON co.id=s.company_id AND co.tenant_id=s.tenant_id
    JOIN locations l ON l.id=s.location_id AND l.tenant_id=s.tenant_id AND l.company_id=s.company_id
    JOIN user_location_access a ON a.tenant_id=s.tenant_id AND a.user_id=s.user_id AND a.company_id=s.company_id AND a.location_id=s.location_id
    WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?`,args:[digest(token),now]})).rows[0];
  if(!current)return null;
  const replacementId=randomUUID();
  await c.batch([
    {sql:"UPDATE sessions SET revoked_at=? WHERE id=? AND token_hash=? AND revoked_at IS NULL",args:[now,current.id,digest(token)],expectedChanges:1},
    {sql:"INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?,?)",args:[replacementId,current.tenant_id,current.user_id,replacementHash,current.company_id,current.location_id,expiresAt,null,now]},
    {sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),current.tenant_id,current.user_id,"identity.session_refreshed","session",replacementId,randomUUID(),"success",JSON.stringify({replacedSessionId:current.id}),now]}
  ],"write");
  return replacement;
}
export async function availableScopes(user:SessionUser):Promise<OperatingScope[]>{const c=await db();const rows=(await c.execute({sql:`SELECT c.id company_id,c.name company_name,l.id location_id,l.name location_name FROM user_location_access a JOIN companies c ON c.id=a.company_id AND c.tenant_id=a.tenant_id JOIN locations l ON l.id=a.location_id AND l.company_id=a.company_id AND l.tenant_id=a.tenant_id WHERE a.tenant_id=? AND a.user_id=? ORDER BY c.name,l.name`,args:[user.tenantId,user.id]})).rows;return rows.map(r=>({companyId:String(r.company_id),companyName:String(r.company_name),locationId:String(r.location_id),locationName:String(r.location_name)}));}
export async function switchScope(token:string,user:SessionUser,companyId:string,locationId:string){const c=await db(),allowed=(await c.execute({sql:`SELECT 1 FROM user_location_access a JOIN locations l ON l.id=a.location_id AND l.tenant_id=a.tenant_id AND l.company_id=a.company_id WHERE a.tenant_id=? AND a.user_id=? AND a.company_id=? AND a.location_id=?`,args:[user.tenantId,user.id,companyId,locationId]})).rows[0];if(!allowed)throw Object.assign(new Error("Location is not available to this account"),{status:403});const now=new Date(),replacement=randomBytes(32).toString("base64url"),replacementId=randomUUID(),current=(await c.execute({sql:"SELECT id FROM sessions WHERE token_hash=? AND tenant_id=? AND user_id=? AND revoked_at IS NULL AND expires_at>?",args:[digest(token),user.tenantId,user.id,now.toISOString()]})).rows[0];if(!current)throw Object.assign(new Error("Session is no longer valid"),{status:401});await c.batch([{sql:"UPDATE sessions SET revoked_at=? WHERE id=? AND token_hash=? AND revoked_at IS NULL",args:[now.toISOString(),current.id,digest(token)],expectedChanges:1},{sql:"INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?,?)",args:[replacementId,user.tenantId,user.id,digest(replacement),companyId,locationId,new Date(now.getTime()+8*3600e3).toISOString(),null,now.toISOString()]},{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"identity.scope_switched","session",replacementId,randomUUID(),"success",JSON.stringify({from:{companyId:user.companyId,locationId:user.locationId},to:{companyId,locationId}}),now.toISOString()]}],"write");return replacement;}
export async function session(tokenOverride?:string):Promise<SessionUser|null>{
  const token=tokenOverride??(await cookieStore()).get(COOKIE)?.value;
  if(!token)return null;
  const c=await db(),r=(await c.execute({
    sql:`SELECT u.*,s.company_id,s.location_id
      FROM sessions s
      JOIN users u ON u.id=s.user_id AND u.tenant_id=s.tenant_id AND u.active=1
      JOIN tenants t ON t.id=s.tenant_id AND t.status='active'
      JOIN companies co ON co.id=s.company_id AND co.tenant_id=s.tenant_id
      JOIN locations l ON l.id=s.location_id AND l.tenant_id=s.tenant_id AND l.company_id=s.company_id
      JOIN user_location_access a ON a.tenant_id=s.tenant_id AND a.user_id=s.user_id AND a.company_id=s.company_id AND a.location_id=s.location_id
      WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?`,
    args:[digest(token),new Date().toISOString()]
  })).rows[0];
  return r?{id:String(r.id),tenantId:String(r.tenant_id),name:String(r.name),email:String(r.email),role:String(r.role),permissions:JSON.parse(String(r.permissions)) as Permission[],companyId:String(r.company_id),locationId:String(r.location_id),isPlatformAdmin:Boolean(r.is_platform_admin)}:null;
}
export async function requestSession(request:Request){
  const token=request.headers.get("cookie")?.split(";").map(part=>part.trim()).find(part=>part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length+1);
  return session(token ? decodeURIComponent(token) : undefined);
}
export async function logout(){const jar=await cookieStore(),token=jar.get(COOKIE)?.value;if(token){const c=await db();await c.execute({sql:"UPDATE sessions SET revoked_at=? WHERE token_hash=?",args:[new Date().toISOString(),digest(token)]});}jar.delete(COOKIE);}
export async function revokeOtherSessions(user:SessionUser,currentToken:string){const c=await db();await c.execute({sql:"UPDATE sessions SET revoked_at=? WHERE tenant_id=? AND user_id=? AND token_hash<>? AND revoked_at IS NULL",args:[new Date().toISOString(),user.tenantId,user.id,digest(currentToken)]});}
export function requirePermission(user:SessionUser|null,p:Permission){if(!user)throw Object.assign(new Error("Authentication required"),{status:401});if(!user.permissions.includes(p))throw Object.assign(new Error("Permission denied"),{status:403});return user;}
export function requirePlatformAdmin(user:SessionUser|null){if(!user)throw Object.assign(new Error("Authentication required"),{status:401});if(!user.isPlatformAdmin)throw Object.assign(new Error("Platform administrator access required"),{status:403});return user;}
