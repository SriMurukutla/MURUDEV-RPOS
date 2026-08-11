import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export async function dashboardData(user:SessionUser,day=new Date().toISOString().slice(0,10)) {
  const c=await db();
  const [stats,recent,low,shift]=await Promise.all([
    c.execute({sql:"SELECT count(*) sales,coalesce(sum(total_cents),0) revenue FROM sales WHERE tenant_id=? AND location_id=? AND created_at LIKE ?",args:[user.tenantId,user.locationId,`${day}%`]}),
    c.execute({sql:"SELECT receipt_number,total_cents,created_at FROM sales WHERE tenant_id=? AND location_id=? ORDER BY created_at DESC LIMIT 5",args:[user.tenantId,user.locationId]}),
    c.execute({sql:"SELECT i.name,v.on_hand FROM inventory v JOIN items i ON i.id=v.item_id AND i.tenant_id=v.tenant_id WHERE v.tenant_id=? AND v.location_id=? AND v.on_hand<15 ORDER BY v.on_hand",args:[user.tenantId,user.locationId]}),
    c.execute({sql:"SELECT s.id,s.status,s.opened_at FROM shifts s JOIN registers r ON r.id=s.register_id AND r.tenant_id=s.tenant_id WHERE s.tenant_id=? AND s.user_id=? AND s.status='open' AND r.location_id=? LIMIT 1",args:[user.tenantId,user.id,user.locationId]})
  ]);
  return {stats:stats.rows[0],recent:recent.rows,low:low.rows,shift:shift.rows[0]??null};
}

export async function locationSales(user:SessionUser,limit=100) {
  const c=await db();
  return (await c.execute({sql:"SELECT receipt_number AS name,created_at AS sku,total_cents AS value FROM sales WHERE tenant_id=? AND location_id=? ORDER BY created_at DESC LIMIT ?",args:[user.tenantId,user.locationId,limit]})).rows;
}

export async function locationRegisters(user:SessionUser) {
  const c=await db();
  return (await c.execute({sql:"SELECT r.name,s.status AS value,s.opened_at AS sku FROM registers r LEFT JOIN shifts s ON s.id=(SELECT latest.id FROM shifts latest WHERE latest.tenant_id=r.tenant_id AND latest.register_id=r.id ORDER BY latest.opened_at DESC LIMIT 1) WHERE r.tenant_id=? AND r.location_id=? ORDER BY r.name",args:[user.tenantId,user.locationId]})).rows;
}
