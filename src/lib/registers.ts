import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export async function registerShiftSnapshot(user:SessionUser){
  const c=await db();
  const [registers,active]=await Promise.all([
    c.execute({sql:`SELECT r.id,r.name,r.status,s.id shift_id,s.user_id,s.opening_cents,s.opened_at,
      COALESCE((SELECT SUM(t.amount_cents) FROM tenders t WHERE t.tenant_id=r.tenant_id AND t.shift_id=s.id AND t.method IN ('cash','cash_stub')),0) sales_cents
      FROM registers r LEFT JOIN shifts s ON s.id=(SELECT x.id FROM shifts x WHERE x.tenant_id=r.tenant_id AND x.register_id=r.id ORDER BY x.opened_at DESC LIMIT 1)
      WHERE r.tenant_id=? AND r.location_id=? ORDER BY r.name`,args:[user.tenantId,user.locationId]}),
    c.execute({sql:`SELECT s.id,s.opening_cents,s.opened_at,
      COALESCE((SELECT SUM(t.amount_cents) FROM tenders t WHERE t.tenant_id=s.tenant_id AND t.shift_id=s.id AND t.method IN ('cash','cash_stub')),0) sales_cents
      FROM shifts s JOIN registers r ON r.id=s.register_id AND r.tenant_id=s.tenant_id
      WHERE s.tenant_id=? AND s.user_id=? AND s.status='open' AND r.location_id=? LIMIT 1`,args:[user.tenantId,user.id,user.locationId]})
  ]);
  return {registers:registers.rows,activeShift:active.rows[0]??null};
}
