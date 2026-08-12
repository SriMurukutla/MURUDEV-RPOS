import {requirePermission,session} from "@/lib/auth";
import {closeShift,openShift,recordDrawerMovement} from "@/lib/operations";
import {registerShiftSnapshot} from "@/lib/registers";
import {requireFeature} from "@/lib/features";
import {z} from "zod";

const body=z.discriminatedUnion("action",[z.object({action:z.enum(["open","close"]),amountCents:z.number().int().min(0).max(10_000_000)}).strict(),z.object({action:z.enum(["pay_in","pay_out"]),amountCents:z.number().int().positive().max(10_000_000),reason:z.string().trim().min(3).max(120)}).strict()]);

export async function GET(){
  try{
    const u=await requireFeature(requirePermission(await session(),"register.manage"),"pos");
    return Response.json({data:await registerShiftSnapshot(u)});
  }catch(error){
    const failure=error as Error&{status?:number};
    return Response.json({error:{code:failure.status===401?"UNAUTHORIZED":"DENIED",message:failure.message}},{status:failure.status??403});
  }
}

export async function POST(req:Request){
  try{
    const u=await requireFeature(requirePermission(await session(),"register.manage"),"pos");
    const parsed=body.safeParse(await req.json().catch(()=>null));
    if(!parsed.success)return Response.json({error:{code:"VALIDATION",message:"Enter a valid shift action and cash amount"}},{status:400});
    if(parsed.data.action==="open")return Response.json({data:await openShift(u,parsed.data.amountCents)});
    if(parsed.data.action==="close")return Response.json({data:await closeShift(u,parsed.data.amountCents)});
    const movement=parsed.data as {action:"pay_in"|"pay_out";amountCents:number;reason:string};
    return Response.json({data:await recordDrawerMovement(u,movement.action,movement.amountCents,movement.reason)});
  }catch(error){
    const failure=error as Error&{status?:number};
    const status=failure.status??500;
    return Response.json({error:{code:status===401?"UNAUTHORIZED":status===403?"DENIED":"SHIFT_ERROR",message:status>=500?"Shift operation could not be completed":failure.message}},{status});
  }
}
