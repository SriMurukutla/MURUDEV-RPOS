import {requirePermission,session} from "@/lib/auth";
import {checkout} from "@/lib/operations";
import {z} from "zod";

const body=z.object({
  idempotencyKey:z.string().regex(/^[a-zA-Z0-9_-]{8,80}$/),
  tenderedCents:z.number().int().min(0).max(100_000_000),
  tenderMethod:z.enum(["cash","card_manual","other"]),
  paymentReference:z.string().trim().max(80).nullable().optional(),
  customerId:z.string().uuid().nullable().optional(),
  lines:z.array(z.object({itemId:z.string().uuid(),quantity:z.number().int().min(1).max(99)})).min(1).max(100)
}).strict();

export async function POST(req:Request){
  try{
    const u=requirePermission(await session(),"pos.sell");
    const parsed=body.safeParse(await req.json().catch(()=>null));
    if(!parsed.success)return Response.json({error:{code:"VALIDATION",message:"Enter a valid cart and tender amount"}},{status:400});
    if(parsed.data.tenderMethod==="card_manual"&&!parsed.data.paymentReference)return Response.json({error:{code:"VALIDATION",message:"Enter the card terminal or gateway reference"}},{status:400});
    return Response.json({data:await checkout(u,parsed.data)});
  }catch(error){
    const failure=error as Error&{status?:number};
    const status=failure.status??500;
    return Response.json({error:{code:status===401?"UNAUTHORIZED":status===403?"DENIED":"CHECKOUT_ERROR",message:status>=500?"Checkout could not be completed":failure.message}},{status});
  }
}
