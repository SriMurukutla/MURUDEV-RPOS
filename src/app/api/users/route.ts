import {requirePermission,session} from "@/lib/auth";
import {BUSINESS_ROLES,createUser,listUsers,setUserActive} from "@/lib/users";
import {z} from "zod";
const createBody=z.object({name:z.string().trim().min(2).max(80),email:z.email().max(200),password:z.string().min(12).max(128),role:z.enum(BUSINESS_ROLES as [string,...string[]])}).strict();
const updateBody=z.object({id:z.string().uuid(),active:z.boolean()}).strict();
function failure(error:unknown){const value=error as Error&{status?:number};const status=error instanceof z.ZodError?400:value.status??500;return Response.json({error:{code:"USER_ERROR",message:error instanceof z.ZodError?(error.issues[0]?.message??"Invalid user details"):status>=500?"User could not be saved":value.message}},{status});}
export async function GET(){try{const user=requirePermission(await session(),"admin.manage");return Response.json({data:await listUsers(user),roles:BUSINESS_ROLES});}catch(error){return failure(error);}}
export async function POST(request:Request){try{const user=requirePermission(await session(),"admin.manage");return Response.json({data:await createUser(user,createBody.parse(await request.json()))},{status:201});}catch(error){return failure(error);}}
export async function PATCH(request:Request){try{const user=requirePermission(await session(),"admin.manage"),input=updateBody.parse(await request.json());return Response.json({data:await setUserActive(user,input.id,input.active)});}catch(error){return failure(error);}}
