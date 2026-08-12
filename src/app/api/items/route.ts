import {requestSession} from "../../../lib/auth.ts";
import {db} from "../../../lib/db.ts";
import {requireFeature} from "../../../lib/features.ts";

export async function GET(req:Request){
  try{
    const current=await requestSession(req);
    if(!current)return Response.json({error:{code:"UNAUTHORIZED",message:"Authentication required"}},{status:401});
    const u=await requireFeature(current,"catalog"),q=new URL(req.url).searchParams.get("q")?.slice(0,60)??"",c=await db();
    const rows=(await c.execute({sql:`SELECT i.id,i.name,i.sku,i.barcode,i.price_cents,i.tax_bps,c.name category,v.on_hand FROM items i LEFT JOIN categories c ON c.id=i.category_id AND c.tenant_id=i.tenant_id JOIN inventory v ON v.item_id=i.id AND v.tenant_id=i.tenant_id AND v.location_id=? WHERE i.tenant_id=? AND i.active=1 AND (i.name LIKE ? OR i.sku LIKE ? OR i.barcode LIKE ?) ORDER BY i.name`,args:[u.locationId,u.tenantId,`%${q}%`,`%${q}%`,`%${q}%`]})).rows;
    return Response.json({data:rows});
  }catch(error){
    const value=error as Error&{status?:number},status=value.status??500;
    return Response.json({error:{code:status===403?"DENIED":"ITEMS_ERROR",message:status>=500?"Items could not be loaded":value.message}},{status});
  }
}
