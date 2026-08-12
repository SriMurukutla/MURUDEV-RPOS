import {randomUUID} from "node:crypto";
import {db} from "./db.ts";
import type {Statement} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export type PostingLine={accountCode:string;debitCents:number;creditCents:number;memo:string};

const defaultAccounts=[
  ["1000","Cash and cash equivalents","asset"],
  ["1100","Card and other tender clearing","asset"],
  ["1200","Inventory","asset"],
  ["2100","Goods received not invoiced","liability"],
  ["2200","Sales tax payable","liability"],
  ["4000","Sales revenue","revenue"]
] as const;

export async function ensureAccountingSchema(tenantId?:string){
  const c=await db();
  await c.execute("CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,code TEXT NOT NULL,name TEXT NOT NULL,type TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL,UNIQUE(tenant_id,code))");
  await c.execute("CREATE TABLE IF NOT EXISTS journal_entries(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,entry_number TEXT NOT NULL,source_type TEXT NOT NULL,source_id TEXT NOT NULL,description TEXT NOT NULL,posted_by TEXT NOT NULL,posted_at TEXT NOT NULL,UNIQUE(tenant_id,entry_number),UNIQUE(tenant_id,source_type,source_id))");
  await c.execute("CREATE TABLE IF NOT EXISTS journal_lines(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL,journal_entry_id TEXT NOT NULL,account_id TEXT NOT NULL,debit_cents INTEGER NOT NULL DEFAULT 0 CHECK(debit_cents>=0),credit_cents INTEGER NOT NULL DEFAULT 0 CHECK(credit_cents>=0),memo TEXT NOT NULL,FOREIGN KEY(journal_entry_id) REFERENCES journal_entries(id),FOREIGN KEY(account_id) REFERENCES accounts(id),CHECK((debit_cents>0 AND credit_cents=0) OR (credit_cents>0 AND debit_cents=0)))");
  await c.execute("CREATE INDEX IF NOT EXISTS journal_lines_tenant_entry ON journal_lines(tenant_id,journal_entry_id)");
  if(tenantId){const now=new Date().toISOString();for(const [code,name,type] of defaultAccounts)await c.execute({sql:"INSERT OR IGNORE INTO accounts VALUES(?,?,?,?,?,?,?)",args:[randomUUID(),tenantId,code,name,type,"active",now]});}
  return c;
}

export async function postingStatements(tenantId:string,actorId:string,sourceType:string,sourceId:string,description:string,lines:PostingLine[],postedAt:string){
  const c=await ensureAccountingSchema(tenantId),debits=lines.reduce((n,line)=>n+line.debitCents,0),credits=lines.reduce((n,line)=>n+line.creditCents,0);
  if(!lines.length||debits!==credits||debits<=0)throw new Error("Journal entry must be positive and balanced");
  const codes=[...new Set(lines.map(line=>line.accountCode))],accounts=(await c.execute({sql:`SELECT id,code FROM accounts WHERE tenant_id=? AND status='active' AND code IN (${codes.map(()=>"?").join(",")})`,args:[tenantId,...codes]})).rows;
  if(accounts.length!==codes.length)throw new Error("Accounting configuration is incomplete");
  const accountIds=new Map(accounts.map(account=>[String(account.code),String(account.id)])),entryId=randomUUID(),entryNumber=`JE-${postedAt.slice(2,10).replaceAll("-","")}-${entryId.slice(0,6).toUpperCase()}`;
  const statements:Statement[]=[{sql:"INSERT INTO journal_entries VALUES(?,?,?,?,?,?,?,?)",args:[entryId,tenantId,entryNumber,sourceType,sourceId,description,actorId,postedAt]}];
  for(const line of lines)statements.push({sql:"INSERT INTO journal_lines VALUES(?,?,?,?,?,?,?)",args:[randomUUID(),tenantId,entryId,accountIds.get(line.accountCode),line.debitCents,line.creditCents,line.memo]});
  statements.push({sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),tenantId,actorId,"accounting.journal_posted","journal_entry",entryId,sourceId,"success",JSON.stringify({entryNumber,sourceType,sourceId,debitCents:debits,lineCount:lines.length}),postedAt]});
  return statements;
}

export async function listAccounting(u:SessionUser){
  const c=await ensureAccountingSchema(u.tenantId),[accounts,entries]=await Promise.all([
    c.execute({sql:`SELECT a.code,a.name,a.type,COALESCE(sum(l.debit_cents-l.credit_cents),0) balance_cents FROM accounts a LEFT JOIN journal_lines l ON l.account_id=a.id AND l.tenant_id=a.tenant_id WHERE a.tenant_id=? GROUP BY a.id ORDER BY a.code`,args:[u.tenantId]}),
    c.execute({sql:`SELECT e.id,e.entry_number,e.source_type,e.description,e.posted_at,sum(l.debit_cents) debit_cents,sum(l.credit_cents) credit_cents FROM journal_entries e JOIN journal_lines l ON l.journal_entry_id=e.id AND l.tenant_id=e.tenant_id WHERE e.tenant_id=? GROUP BY e.id ORDER BY e.posted_at DESC LIMIT 100`,args:[u.tenantId]})
  ]);
  return {accounts:accounts.rows,entries:entries.rows};
}
