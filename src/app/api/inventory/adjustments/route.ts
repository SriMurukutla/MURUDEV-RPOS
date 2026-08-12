import {requirePermission,session} from "@/lib/auth";
import {adjustInventory} from "@/lib/operations";
import {z} from "zod";
const body=z.object({itemId:z.string().uuid(),delta:z.number().int().min(-1_000_000).max(1_000_000).refine(x=>x!==0,"Adjustment cannot be zero"),expectedVersion:z.number().int().min(0),reason:z.string().trim().min(3).max(120)});
export async function POST(req:Request){try{const u=requirePermission(await session(),"inventory.manage"),input=body.parse(await req.json());return Response.json({data:await adjustInventory(u,input.itemId,input.delta,input.expectedVersion,input.reason)});}catch(error){const x=error as Error&{status?:number};return Response.json({error:{code:x.status===403?"DENIED":"INVENTORY_ERROR",message:x instanceof z.ZodError?x.issues[0]?.message:x.message}},{status:x instanceof z.ZodError?400:x.status??500});}}
