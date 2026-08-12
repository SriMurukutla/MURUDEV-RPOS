import {requirePlatformAdmin,session} from "@/lib/auth";
import {FEATURE_CATALOG,isFeatureKey,listTenantAccess,updateTenantAccess} from "@/lib/features";
import {z} from "zod";

const body=z.object({tenantId:z.string().trim().min(1).max(100),planName:z.string().trim().min(2).max(60),status:z.enum(["trial","active","past_due","suspended","cancelled"]),currentPeriodEnd:z.iso.datetime().nullable(),seatLimit:z.number().int().min(1).max(10000),enabledFeatures:z.array(z.string()).max(FEATURE_CATALOG.length)}).strict();
function failure(error:unknown){const value=error as Error&{status?:number};const status=error instanceof z.ZodError?400:value.status??500;return Response.json({error:{code:"SUBSCRIPTION_ERROR",message:error instanceof z.ZodError?(error.issues[0]?.message??"Invalid subscription settings"):status>=500?"Subscription settings could not be saved":value.message}},{status});}
export async function GET(){try{const user=requirePlatformAdmin(await session());return Response.json({data:await listTenantAccess(user),catalog:FEATURE_CATALOG});}catch(error){return failure(error);}}
export async function PATCH(request:Request){try{const user=requirePlatformAdmin(await session()),input=body.parse(await request.json());if(!input.enabledFeatures.every(isFeatureKey))return Response.json({error:{code:"SUBSCRIPTION_ERROR",message:"Unknown feature selected"}},{status:400});return Response.json({data:await updateTenantAccess(user,{...input,enabledFeatures:input.enabledFeatures})});}catch(error){return failure(error);}}
