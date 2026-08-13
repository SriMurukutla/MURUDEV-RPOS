import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export async function dashboardData(user:SessionUser,day=new Date().toISOString().slice(0,10)) {
  const c=await db();
  const [stats,recent,low,shift,workspace]=await Promise.all([
    c.execute({sql:"SELECT count(*) sales,coalesce(sum(total_cents),0) revenue FROM sales WHERE tenant_id=? AND location_id=? AND created_at LIKE ?",args:[user.tenantId,user.locationId,`${day}%`]}),
    c.execute({sql:"SELECT receipt_number,total_cents,created_at FROM sales WHERE tenant_id=? AND location_id=? ORDER BY created_at DESC LIMIT 5",args:[user.tenantId,user.locationId]}),
    c.execute({sql:"SELECT i.name,v.on_hand FROM inventory v JOIN items i ON i.id=v.item_id AND i.tenant_id=v.tenant_id WHERE v.tenant_id=? AND v.location_id=? AND v.on_hand<15 ORDER BY v.on_hand",args:[user.tenantId,user.locationId]}),
    c.execute({sql:"SELECT s.id,s.status,s.opened_at FROM shifts s JOIN registers r ON r.id=s.register_id AND r.tenant_id=s.tenant_id WHERE s.tenant_id=? AND s.user_id=? AND s.status='open' AND r.location_id=? LIMIT 1",args:[user.tenantId,user.id,user.locationId]}),
    c.execute({sql:"SELECT c.name company,c.currency,l.name location FROM companies c JOIN locations l ON l.id=? AND l.tenant_id=c.tenant_id AND l.company_id=c.id WHERE c.id=? AND c.tenant_id=?",args:[user.locationId,user.companyId,user.tenantId]})
  ]);
  return {stats:stats.rows[0],recent:recent.rows,low:low.rows,shift:shift.rows[0]??null,workspace:workspace.rows[0]};
}

export async function locationSales(user:SessionUser,limit=100) {
  const c=await db();
  return (await c.execute({sql:"SELECT receipt_number AS name,created_at AS sku,total_cents AS value FROM sales WHERE tenant_id=? AND location_id=? ORDER BY created_at DESC LIMIT ?",args:[user.tenantId,user.locationId,limit]})).rows;
}

export async function locationRegisters(user:SessionUser) {
  const c=await db();
  return (await c.execute({sql:"SELECT r.name,s.status AS value,s.opened_at AS sku FROM registers r LEFT JOIN shifts s ON s.id=(SELECT latest.id FROM shifts latest WHERE latest.tenant_id=r.tenant_id AND latest.register_id=r.id ORDER BY latest.opened_at DESC LIMIT 1) WHERE r.tenant_id=? AND r.location_id=? ORDER BY r.name",args:[user.tenantId,user.locationId]})).rows;
}

export async function salesReport(user:SessionUser,day=new Date().toISOString().slice(0,10)) {
  const c=await db(),range=`${day}%`;
  const [summary,tenders,products,hours,workspace]=await Promise.all([
    c.execute({sql:"SELECT count(*) transactions,coalesce(sum(subtotal_cents),0) subtotal_cents,coalesce(sum(tax_cents),0) tax_cents,coalesce(sum(total_cents),0) total_cents,coalesce(round(avg(total_cents)),0) average_cents FROM sales WHERE tenant_id=? AND location_id=? AND created_at LIKE ?",args:[user.tenantId,user.locationId,range]}),
    c.execute({sql:"SELECT t.method,coalesce(sum(t.amount_cents),0) amount_cents,count(DISTINCT t.sale_id) transactions FROM tenders t JOIN sales s ON s.id=t.sale_id AND s.tenant_id=t.tenant_id WHERE s.tenant_id=? AND s.location_id=? AND s.created_at LIKE ? GROUP BY t.method ORDER BY amount_cents DESC",args:[user.tenantId,user.locationId,range]}),
    c.execute({sql:"SELECT l.name,l.sku,sum(l.quantity) quantity,sum(l.total_cents) total_cents FROM sale_lines l JOIN sales s ON s.id=l.sale_id WHERE s.tenant_id=? AND s.location_id=? AND s.created_at LIKE ? GROUP BY l.item_id,l.name,l.sku ORDER BY quantity DESC,total_cents DESC LIMIT 8",args:[user.tenantId,user.locationId,range]}),
    c.execute({sql:"SELECT substr(created_at,12,2) hour,count(*) transactions,sum(total_cents) total_cents FROM sales WHERE tenant_id=? AND location_id=? AND created_at LIKE ? GROUP BY substr(created_at,12,2) ORDER BY hour",args:[user.tenantId,user.locationId,range]}),
    c.execute({sql:"SELECT c.currency,c.name company,l.name location FROM companies c JOIN locations l ON l.id=? AND l.tenant_id=c.tenant_id AND l.company_id=c.id WHERE c.id=? AND c.tenant_id=?",args:[user.locationId,user.companyId,user.tenantId]})
  ]);
  return {day,summary:summary.rows[0],tenders:tenders.rows,products:products.rows,hours:hours.rows,workspace:workspace.rows[0]};
}
