import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export type AuditFilters={query?:string;action?:string;outcome?:string;limit?:number;offset?:number};
export type AuditEvent={id:string;action:string;target_type:string;target_id:string;outcome:string;detail:Record<string,unknown>;created_at:string;actor_name:string};
export type AuditResult={events:AuditEvent[];hasMore:boolean;nextOffset:number;facets:{action:string;outcome:string;count:number}[]};

export async function listAuditEvents(user:SessionUser,filters:AuditFilters={}):Promise<AuditResult>{
  const c=await db(),where=["e.tenant_id=?"],args:unknown[]=[user.tenantId];
  const query=filters.query?.trim().slice(0,120);
  if(query){where.push("(e.action LIKE ? ESCAPE '\\' OR e.target_type LIKE ? ESCAPE '\\' OR e.target_id LIKE ? ESCAPE '\\' OR COALESCE(u.name,'System') LIKE ? ESCAPE '\\' OR e.detail LIKE ? ESCAPE '\\')");const pattern=`%${query.replace(/[\\%_]/g,"\\$&")}%`;args.push(pattern,pattern,pattern,pattern,pattern)}
  if(filters.action){where.push("e.action=?");args.push(filters.action)}
  if(filters.outcome){where.push("e.outcome=?");args.push(filters.outcome)}
  const limit=Math.min(100,Math.max(1,filters.limit??50)),offset=Math.max(0,filters.offset??0);
  const sql=`SELECT e.id,e.action,e.target_type,e.target_id,e.outcome,e.detail,e.created_at,COALESCE(u.name,'System') actor_name FROM audit_events e LEFT JOIN users u ON u.id=e.actor_id AND u.tenant_id=e.tenant_id WHERE ${where.join(" AND ")} ORDER BY e.created_at DESC,e.id DESC LIMIT ? OFFSET ?`;
  const rows=(await c.execute({sql,args:[...args,limit+1,offset]})).rows;
  const facets=offset===0?await c.execute({sql:"SELECT action,outcome,count(*) count FROM audit_events WHERE tenant_id=? GROUP BY action,outcome ORDER BY action",args:[user.tenantId]}):null;
  return {events:rows.slice(0,limit).map(row=>({id:String(row.id),action:String(row.action),target_type:String(row.target_type),target_id:String(row.target_id),outcome:String(row.outcome),created_at:String(row.created_at),actor_name:String(row.actor_name),detail:safeDetail(row.detail)})),hasMore:rows.length>limit,nextOffset:offset+Math.min(rows.length,limit),facets:(facets?.rows??[]).map(row=>({action:String(row.action),outcome:String(row.outcome),count:Number(row.count)}))};
}

function safeDetail(value:unknown):Record<string,unknown>{try{const parsed:unknown=JSON.parse(String(value));return parsed!==null&&typeof parsed==="object"&&!Array.isArray(parsed)?parsed as Record<string,unknown>: {}}catch{return {}}}
