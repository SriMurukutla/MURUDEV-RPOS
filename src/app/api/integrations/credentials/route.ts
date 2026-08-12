import {requirePermission,session} from "@/lib/auth";
import {createIntegrationCredential,listIntegrationCredentials,revokeIntegrationCredential} from "@/lib/integrations";
import {z} from "zod";
const body=z.discriminatedUnion("action",[z.object({action:z.literal("create"),name:z.string().trim().min(2).max(80)}).strict(),z.object({action:z.literal("revoke"),id:z.string().uuid()}).strict()]);
const authorized=async()=>{const user=await session();return requirePermission(user,"admin.manage")};
const failure=(error:unknown)=>{const value=error as Error&{status?:number},status=error instanceof z.ZodError?400:value.status??500;return Response.json({error:{code:status===401?"UNAUTHENTICATED":status===403?"DENIED":"INTEGRATION_ERROR",message:status>=500?"Integration operation failed":error instanceof z.ZodError?error.issues[0]?.message:value.message}},{status})};
export async function GET(){try{return Response.json({data:await listIntegrationCredentials(await authorized())});}catch(error){return failure(error)}}
export async function POST(request:Request){try{const user=await authorized(),input=body.parse(await request.json());return Response.json({data:input.action==="create"?await createIntegrationCredential(user,input.name):await revokeIntegrationCredential(user,input.id)},{status:input.action==="create"?201:200});}catch(error){return failure(error)}}
