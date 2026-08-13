import {requirePermission,requestSession} from "../../../lib/auth.ts";
import {listAuditEvents} from "../../../lib/audit.ts";
import {z} from "zod";

const query=z.object({q:z.string().max(120).optional(),action:z.string().max(100).optional(),outcome:z.enum(["success","denied","failure"]).optional(),offset:z.coerce.number().int().min(0).max(100000).default(0)});

export async function GET(request:Request){try{const user=requirePermission(await requestSession(request),"admin.manage"),url=new URL(request.url),input=query.parse(Object.fromEntries(url.searchParams));return Response.json({data:await listAuditEvents(user,{query:input.q,action:input.action,outcome:input.outcome,offset:input.offset})});}catch(error){const value=error as Error&{status?:number},status=error instanceof z.ZodError?400:value.status??500;return Response.json({error:{code:status===401?"AUTH_REQUIRED":status===403?"DENIED":"AUDIT_ERROR",message:error instanceof z.ZodError?error.issues[0]?.message:value.message}},{status})}}
