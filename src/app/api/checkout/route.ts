import {requestSession,requirePermission} from "../../../lib/auth.ts";
import {checkout} from "../../../lib/operations.ts";
import {z} from "zod";
import {requireFeature} from "../../../lib/features.ts";

const body=z.object({
  idempotencyKey:z.string().regex(/^[a-zA-Z0-9_-]{8,80}$/),
  payments:z.array(z.object({method:z.enum(["cash","card_manual","other"]),amountCents:z.number().int().positive().max(100_000_000),reference:z.string().trim().max(80).nullable().optional(),connectorId:z.string().uuid().nullable().optional()}).strict()).min(1).max(3),
  customerId:z.string().uuid().nullable().optional(),
  salesOrderId:z.string().uuid().nullable().optional(),
  lines:z.array(z.object({itemId:z.string().uuid(),quantity:z.number().int().min(1).max(99)})).min(1).max(100)
}).strict();

export async function POST(req:Request){
  try{
    const u=requirePermission(await requestSession(req),"pos.sell");
    await requireFeature(u,"pos");
    const parsed=body.safeParse(await req.json().catch(()=>null));
    if(!parsed.success)return Response.json({error:{code:"VALIDATION",message:"Enter a valid cart and tender amount"}},{status:400});
    if(parsed.data.payments.some(payment=>payment.method==="card_manual"&&!payment.reference))return Response.json({error:{code:"VALIDATION",message:"Enter the card terminal or gateway reference"}},{status:400});
    return Response.json({data:await checkout(u,parsed.data)});
  }catch(error){
    const failure=error as Error&{status?:number};
    const status=failure.status??500;
    return Response.json({error:{code:status===401?"UNAUTHORIZED":status===403?"DENIED":"CHECKOUT_ERROR",message:status>=500?"Checkout could not be completed":failure.message}},{status});
  }
}
