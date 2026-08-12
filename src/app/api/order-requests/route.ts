import {requestSession,requirePermission} from "../../../lib/auth.ts";
import {createOrderRequest,listOrderRequests,updateOrderRequest} from "../../../lib/order-requests.ts";
import {requireFeature} from "../../../lib/features.ts";
import {z} from "zod";

const optional=z.string().trim().max(254).transform(value=>value||null);
const create=z.object({action:z.literal("create"),customerId:z.union([z.string().uuid(),z.literal("")]).optional().transform(value=>value||null),channel:z.enum(["manual","email","whatsapp","telegram"]),externalReference:optional,contactName:z.string().trim().min(2).max(120),contactValue:optional,requestText:z.string().trim().min(3).max(2000)}).strict();
const update=z.object({action:z.literal("status"),id:z.string().uuid(),status:z.enum(["new","reviewing","accepted","declined"])}).strict();
const body=z.discriminatedUnion("action",[create,update]);
const authorized=async(request:Request)=>{const user=await requestSession(request),permitted=user?.permissions.includes("admin.manage")?user:requirePermission(user,"customers.manage");return requireFeature(permitted,"orders")};
const failure=(error:unknown)=>{const value=error as Error&{status?:number},status=error instanceof z.ZodError?400:value.status??500;return Response.json({error:{code:status===403?"DENIED":"ORDER_REQUEST_ERROR",message:status>=500?"Order request operation failed":error instanceof z.ZodError?error.issues[0]?.message:value.message}},{status})};
export async function GET(request:Request){try{return Response.json({data:await listOrderRequests(await authorized(request))});}catch(error){return failure(error)}}
export async function POST(request:Request){try{const user=await authorized(request),input=body.parse(await request.json());if(input.action==="create")return Response.json({data:await createOrderRequest(user,input)},{status:201});return Response.json({data:await updateOrderRequest(user,input.id,input.status)});}catch(error){return failure(error)}}
