import {session} from "@/lib/auth";
import {db} from "@/lib/db";
import {newMfaSecret,newRecoveryCodes,provisioningUri,verifyTotp} from "@/lib/mfa";
import {createHash,randomUUID} from "node:crypto";
import {z} from "zod";

const enrollment=z.object({secret:z.string().regex(/^[0-9a-f]{40}$/),code:z.string().regex(/^\d{6}$/)});
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");

export async function GET(){const user=await session();if(!user)return Response.json({error:{code:"UNAUTHORIZED",message:"Authentication required"}},{status:401});const c=await db(),enabled=!!(await c.execute({sql:"SELECT 1 enabled FROM user_mfa WHERE tenant_id=? AND user_id=?",args:[user.tenantId,user.id]})).rows[0];if(enabled)return Response.json({data:{enabled:true}},{headers:{"Cache-Control":"no-store"}});const secret=newMfaSecret();return Response.json({data:{enabled:false,secret,provisioningUri:provisioningUri(secret,user.email)}},{headers:{"Cache-Control":"no-store"}});}

export async function POST(request:Request){const user=await session();if(!user)return Response.json({error:{code:"UNAUTHORIZED",message:"Authentication required"}},{status:401});const parsed=enrollment.safeParse(await request.json().catch(()=>null));if(!parsed.success||!verifyTotp(parsed.data.secret,parsed.data.code))return Response.json({error:{code:"INVALID_CODE",message:"Enter the current six-digit authenticator code"}},{status:400});const recoveryCodes=newRecoveryCodes(),now=new Date().toISOString(),c=await db();try{await c.batch([{sql:"INSERT INTO user_mfa VALUES(?,?,?,?,?)",args:[user.id,user.tenantId,parsed.data.secret,JSON.stringify(recoveryCodes.map(hash)),now]},{sql:"UPDATE users SET mfa_enabled=1 WHERE id=? AND tenant_id=?",args:[user.id,user.tenantId]},{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"identity.mfa_enabled","user",user.id,randomUUID(),"success","{}",now]}],"write");}catch{return Response.json({error:{code:"ALREADY_ENABLED",message:"Multi-factor authentication is already enabled"}},{status:409});}return Response.json({data:{enabled:true,recoveryCodes}},{headers:{"Cache-Control":"no-store"}});}
