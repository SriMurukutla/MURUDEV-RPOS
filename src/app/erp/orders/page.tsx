import {session} from "@/lib/auth";
import {listCustomers} from "@/lib/customers";
import {db} from "@/lib/db";
import {listOrderRequests} from "@/lib/order-requests";
import {listSalesOrders} from "@/lib/sales-orders";
import Link from "next/link";
import {OrderRequestManager} from "./order-request-manager";
import {SalesOrderManager} from "./sales-order-manager";
import {requireFeaturePage} from "@/lib/features";

export default async function Page(){
  const user=await requireFeaturePage((await session())!,"orders"),requests=await listOrderRequests(user),c=await db(),items=(await c.execute({sql:"SELECT id,name,sku,price_cents FROM items WHERE tenant_id=? AND active=1 ORDER BY name",args:[user.tenantId]})).rows,orders=await listSalesOrders(user),canManage=user.permissions.includes("admin.manage")||user.permissions.includes("customers.manage"),nextOrder=orders.find(order=>order.status==="confirmed");
  return <main className="page">{nextOrder&&<section className="panel"><div className="table-toolbar"><div><b>Ready for fulfillment</b><span>{String(nextOrder.order_number)} can be loaded into the register with its confirmed items.</span></div><Link className="primary compact" href={`/erp/pos?order=${String(nextOrder.id)}`}>Fulfill in POS</Link></div></section>}<OrderRequestManager initialRequests={requests as never} customers={await listCustomers(user) as never} canManage={canManage}/><SalesOrderManager initialOrders={orders as never} requests={requests as never} items={items as never} canManage={canManage}/></main>
}
