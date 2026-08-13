import {requirePermission,session} from "@/lib/auth";
import {listAuditEvents} from "@/lib/audit";
import {AuditExplorer} from "./audit-explorer";

export default async function AuditPage(){const user=requirePermission(await session(),"admin.manage"),data=await listAuditEvents(user);return <main className="page"><div className="page-heading"><div><span className="eyebrow">SECURITY & COMPLIANCE</span><h1>Audit trail</h1><p>Search tenant activity, review outcomes, and inspect mutation context.</p></div></div><AuditExplorer initial={data}/></main>}
