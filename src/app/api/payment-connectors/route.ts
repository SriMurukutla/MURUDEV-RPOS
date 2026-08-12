import {requirePermission,session} from "@/lib/auth";
import {createPaymentConnector,listPaymentConnectors,setPaymentConnectorActive} from "@/lib/payment-connectors";
import {requireFeature} from "@/lib/features";
import {z} from "zod";
const body=z.discriminatedUnion("action",[z.object({action:z.literal("create"),name:z.string().trim().min(2).max(60),provider:z.enum(["stripe_terminal","square","adyen","other"]),mode:z.enum(["test","live"]),externalAccountRef:z.string().trim().max(80).nullable().optional()}).strict(),z.object({action:z.literal("set_active"),id:z.string().uuid(),active:z.boolean()}).strict()]);
const authorized=async()=>requireFeature(requirePermission(await session(),"admin.manage"),"pos");
function failure(error:unknown){const value=error as Error&{status?:number},status=error instanceof z.ZodError?400:value.status??500;return Response.json({error:{code:status===401?"UNAUTHENTICATED":status===403?"DENIED":"PAYMENT_CONNECTOR_ERROR",message:status>=500?"Payment connector operation failed":error instanceof z.ZodError?error.issues[0]?.message:value.message}},{status});}
export async function GET(){try{return Response.json({data:await listPaymentConnectors(await authorized(),true)});}catch(error){return failure(error)}}
export async function POST(request:Request){try{const user=await authorized(),input=body.parse(await request.json());return Response.json({data:input.action==="create"?await createPaymentConnector(user,input):await setPaymentConnectorActive(user,input.id,input.active)},{status:input.action==="create"?201:200});}catch(error){return failure(error)}}
