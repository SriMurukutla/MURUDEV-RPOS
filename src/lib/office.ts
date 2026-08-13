import {randomUUID} from "node:crypto";
import {db} from "./db.ts";
import type {SessionUser} from "./domain.ts";

export type OfficeType="document"|"spreadsheet"|"presentation";
export type OfficeDocument={id:string;type:OfficeType;title:string;content:string;version:number;createdBy:string;updatedBy:string;createdAt:string;updatedAt:string};

const map=(row:Record<string,unknown>):OfficeDocument=>({id:String(row.id),type:String(row.type) as OfficeType,title:String(row.title),content:String(row.content),version:Number(row.version),createdBy:String(row.created_by),updatedBy:String(row.updated_by),createdAt:String(row.created_at),updatedAt:String(row.updated_at)});

export async function listOfficeDocuments(user:SessionUser){const c=await db();return (await c.execute({sql:"SELECT id,type,title,content,version,created_by,updated_by,created_at,updated_at FROM office_documents WHERE tenant_id=? AND location_id=? ORDER BY updated_at DESC,title",args:[user.tenantId,user.locationId]})).rows.map(map);}

export async function createOfficeDocument(user:SessionUser,input:{type:OfficeType;title:string;content:string}){const c=await db(),id=randomUUID(),now=new Date().toISOString();await c.batch([{sql:"INSERT INTO office_documents VALUES(?,?,?,?,?,?,?,?,?,?,?)",args:[id,user.tenantId,user.locationId,input.type,input.title,input.content,1,user.id,user.id,now,now]},{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"office.document_created","office_document",id,randomUUID(),"success",JSON.stringify({locationId:user.locationId,type:input.type,title:input.title}),now]}],"write");return map((await c.execute({sql:"SELECT * FROM office_documents WHERE id=? AND tenant_id=? AND location_id=?",args:[id,user.tenantId,user.locationId]})).rows[0]);}

export async function updateOfficeDocument(user:SessionUser,input:{id:string;title:string;content:string;version:number}){const c=await db(),now=new Date().toISOString();await c.batch([{sql:"UPDATE office_documents SET title=?,content=?,version=version+1,updated_by=?,updated_at=? WHERE id=? AND tenant_id=? AND location_id=? AND version=?",args:[input.title,input.content,user.id,now,input.id,user.tenantId,user.locationId,input.version],expectedChanges:1},{sql:"INSERT INTO audit_events VALUES(?,?,?,?,?,?,?,?,?,?)",args:[randomUUID(),user.tenantId,user.id,"office.document_updated","office_document",input.id,randomUUID(),"success",JSON.stringify({locationId:user.locationId,version:input.version+1}),now]}],"write");return map((await c.execute({sql:"SELECT * FROM office_documents WHERE id=? AND tenant_id=? AND location_id=?",args:[input.id,user.tenantId,user.locationId]})).rows[0]);}
