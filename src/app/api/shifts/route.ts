import {requirePermission,session} from "@/lib/auth";
import {closeShift,openShift} from "@/lib/operations";
import {registerShiftSnapshot} from "@/lib/registers";
import {z} from "zod";

const body=z.object({action:z.enum(["open","close"]),amountCents:z.number().int().min(0).max(10_000_000)}).strict();

export async function GET(){
  try{
    const u=requirePermission(await session(),"register.manage");
    return Response.json({data:await registerShiftSnapshot(u)});
  }catch(error){
    const failure=error as Error&{status?:number};
    return Response.json({error:{code:failure.status===401?"UNAUTHORIZED":"DENIED",message:failure.message}},{status:failure.status??403});
  }
}

export async function POST(req:Request){
  try{
    const u=requirePermission(await session(),"register.manage");
    const parsed=body.safeParse(await req.json().catch(()=>null));
    if(!parsed.success)return Response.json({error:{code:"VALIDATION",message:"Enter a valid shift action and cash amount"}},{status:400});
    return Response.json({data:parsed.data.action==="open"?await openShift(u,parsed.data.amountCents):await closeShift(u,parsed.data.amountCents)});
  }catch(error){
    const failure=error as Error&{status?:number};
    const status=failure.status??500;
    return Response.json({error:{code:status===401?"UNAUTHORIZED":status===403?"DENIED":"SHIFT_ERROR",message:status>=500?"Shift operation could not be completed":failure.message}},{status});
  }
}
