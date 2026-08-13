import {requirePermission,session} from "@/lib/auth";
import {companyCurrency,updateCompanyCurrency} from "@/lib/currency";
import {z} from "zod";
const body=z.object({currency:z.string().trim().length(3)}).strict();
function failure(error:unknown){const value=error as Error&{status?:number};const status=error instanceof z.ZodError?400:value.status??500;return Response.json({error:{code:"CURRENCY_ERROR",message:status>=500?"Currency could not be saved":error instanceof z.ZodError?"Select a three-letter currency code":value.message}},{status});}
export async function GET(){try{const user=await session();if(!user)return Response.json({error:{code:"UNAUTHORIZED",message:"Authentication required"}},{status:401});return Response.json({data:{currency:await companyCurrency(user)}});}catch(error){return failure(error);}}
export async function PATCH(request:Request){try{const user=requirePermission(await session(),"admin.manage"),input=body.parse(await request.json());return Response.json({data:await updateCompanyCurrency(user,input.currency)});}catch(error){return failure(error);}}
