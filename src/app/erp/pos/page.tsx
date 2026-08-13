import {session} from "@/lib/auth";
import {listCustomers} from "@/lib/customers";
import {db} from "@/lib/db";
import {POS} from "./pos";
import {listPaymentConnectors} from "@/lib/payment-connectors";
import {getSalesOrderForCheckout} from "@/lib/sales-orders";
import {requireFeaturePage} from "@/lib/features";

export default async function Page({searchParams}:{searchParams:Promise<{order?:string}>}){
  const u=await requireFeaturePage((await session())!,"pos"),c=await db();
  const orderId=(await searchParams).order,order=orderId&&/^[0-9a-f-]{36}$/i.test(orderId)?await getSalesOrderForCheckout(u,orderId):null;
  const items=(await c.execute({sql:`SELECT i.id,i.name,i.sku,i.barcode,i.image_data_url imageDataUrl,i.price_cents priceCents,i.tax_bps taxBps,c.name category,v.on_hand onHand FROM items i JOIN inventory v ON v.item_id=i.id AND v.tenant_id=i.tenant_id LEFT JOIN categories c ON c.id=i.category_id AND c.tenant_id=i.tenant_id WHERE i.tenant_id=? AND v.location_id=? AND i.active=1 ORDER BY i.name`,args:[u.tenantId,u.locationId]})).rows.map(r=>({id:String(r.id),name:String(r.name),sku:String(r.sku),barcode:String(r.barcode),imageDataUrl:r.imageDataUrl?String(r.imageDataUrl):null,priceCents:Number(r.priceCents),taxBps:Number(r.taxBps),category:String(r.category??"Uncategorized"),onHand:Number(r.onHand)}));
  const shift=(await c.execute({sql:"SELECT s.id FROM shifts s JOIN registers r ON r.id=s.register_id AND r.tenant_id=s.tenant_id WHERE s.tenant_id=? AND s.user_id=? AND s.status='open' AND r.location_id=?",args:[u.tenantId,u.id,u.locationId]})).rows[0];
  const customers=(await listCustomers(u)).map(x=>({id:String(x.id),name:String(x.display_name),number:String(x.customer_number),email:x.email?String(x.email):null}));
  const connectors=(await listPaymentConnectors(u)).map(row=>({id:String(row.id),name:String(row.name),provider:String(row.provider),mode:String(row.mode)}));
  return <POS initialItems={items} initialCustomers={customers} initialConnectors={connectors} hasShift={!!shift} initialOrder={order}/>;
}
