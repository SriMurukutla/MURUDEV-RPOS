import {requirePermission,session} from "@/lib/auth";
import {listAccounting} from "@/lib/accounting";
import {requireFeature} from "@/lib/features";

export async function GET(){try{return Response.json({data:await listAccounting(await requireFeature(requirePermission(await session(),"admin.manage"),"accounting"))});}catch(error){const value=error as Error&{status?:number},status=value.status??500;return Response.json({error:{code:status===403?"DENIED":"ACCOUNTING_ERROR",message:status>=500?"Accounting data could not be loaded":value.message}},{status});}}
