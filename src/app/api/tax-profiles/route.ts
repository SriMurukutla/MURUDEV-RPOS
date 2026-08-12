import {requirePermission,session} from "@/lib/auth";
import {db} from "@/lib/db";
import {createTaxProfile,setTaxProfileActive} from "@/lib/operations";
import {z} from "zod";

const createBody=z.object({name:z.string().trim().min(2).max(80),code:z.string().trim().min(2).max(24).regex(/^[A-Za-z0-9_-]+$/).transform(value=>value.toUpperCase()),rateBps:z.number().int().min(0).max(10_000),description:z.string().trim().max(240).default("")}).strict();
const updateBody=z.object({id:z.string().uuid(),active:z.boolean()}).strict();
function failure(error:unknown){const value=error as Error&{status?:number};const status=error instanceof z.ZodError?400:value.status??500;return Response.json({error:{code:status===403?"DENIED":"TAX_PROFILE_ERROR",message:error instanceof z.ZodError?(error.issues[0]?.message??"Invalid tax profile"):status>=500?"Tax profile could not be saved":value.message}},{status});}
export async function GET(){try{const user=requirePermission(await session(),"admin.manage"),client=await db();const rows=(await client.execute({sql:"SELECT t.id,t.name,t.code,t.rate_bps,t.description,t.active,count(i.id) item_count FROM tax_profiles t LEFT JOIN items i ON i.tenant_id=t.tenant_id AND i.tax_profile_id=t.id AND i.active=1 WHERE t.tenant_id=? GROUP BY t.id ORDER BY t.active DESC,t.rate_bps,t.name",args:[user.tenantId]})).rows;return Response.json({data:rows});}catch(error){return failure(error);}}
export async function POST(request:Request){try{const user=requirePermission(await session(),"admin.manage");return Response.json({data:await createTaxProfile(user,createBody.parse(await request.json()))},{status:201});}catch(error){return failure(error);}}
export async function PATCH(request:Request){try{const user=requirePermission(await session(),"admin.manage"),input=updateBody.parse(await request.json());return Response.json({data:await setTaxProfileActive(user,input.id,input.active)});}catch(error){return failure(error);}}
