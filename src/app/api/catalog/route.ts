import {requirePermission,session} from "@/lib/auth";
import {requireFeature} from "@/lib/features";
import {db} from "@/lib/db";
import {createItem} from "@/lib/operations";
import {z} from "zod";

const item=z.object({name:z.string().trim().min(2).max(120),sku:z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9._-]+$/).transform(x=>x.toUpperCase()),barcode:z.string().trim().min(3).max(48).regex(/^[A-Za-z0-9._-]+$/),categoryId:z.string().min(1).nullable(),priceCents:z.number().int().min(0).max(100_000_000),taxProfileId:z.string().min(1),openingStock:z.number().int().min(0).max(1_000_000)});
const failure=(error:unknown)=>{const x=error as Error&{status?:number};return Response.json({error:{code:x.status===403?"DENIED":"CATALOG_ERROR",message:x instanceof z.ZodError?x.issues[0]?.message:x.message}},{status:x instanceof z.ZodError?400:x.status??500});};
export async function GET(){try{const u=await requireFeature(requirePermission(await session(),"catalog.manage"),"catalog"),c=await db();const [items,categories]=await Promise.all([c.execute({sql:"SELECT i.id,i.name,i.sku,i.barcode,i.price_cents,i.tax_bps,i.category_id,v.on_hand,v.version FROM items i JOIN inventory v ON v.item_id=i.id AND v.tenant_id=i.tenant_id AND v.location_id=? WHERE i.tenant_id=? AND i.active=1 ORDER BY i.name",args:[u.locationId,u.tenantId]}),c.execute({sql:"SELECT id,name FROM categories WHERE tenant_id=? ORDER BY name",args:[u.tenantId]})]);return Response.json({data:{items:items.rows,categories:categories.rows}});}catch(error){return failure(error);}}
export async function POST(req:Request){try{const u=await requireFeature(requirePermission(await session(),"catalog.manage"),"catalog"),input=item.parse(await req.json());return Response.json({data:await createItem(u,input)},{status:201});}catch(error){return failure(error);}}
