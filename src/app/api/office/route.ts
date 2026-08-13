import {requirePermission,session} from "@/lib/auth";
import {requireFeature} from "@/lib/features";
import {createOfficeDocument,listOfficeDocuments,updateOfficeDocument} from "@/lib/office";
import {z} from "zod";

const create=z.object({action:z.literal("create"),type:z.enum(["document","spreadsheet","presentation"]),title:z.string().trim().min(1).max(120),content:z.string().max(200000)}).strict();
const update=z.object({action:z.literal("update"),id:z.string().uuid(),title:z.string().trim().min(1).max(120),content:z.string().max(200000),version:z.number().int().positive()}).strict();
const body=z.discriminatedUnion("action",[create,update]);
async function authorized(){return requireFeature(requirePermission(await session(),"admin.manage"),"office")}
function failure(error:unknown){const value=error as Error&{status?:number},status=error instanceof z.ZodError?400:value.status??500;return Response.json({error:{code:status===409?"VERSION_CONFLICT":status===403?"DENIED":"OFFICE_ERROR",message:error instanceof z.ZodError?(error.issues[0]?.message??"Invalid document"):status>=500?"Office document could not be saved":value.message}},{status});}
export async function GET(){try{return Response.json({data:await listOfficeDocuments(await authorized())});}catch(error){return failure(error)}}
export async function POST(request:Request){try{const user=await authorized(),input=body.parse(await request.json());return Response.json({data:input.action==="create"?await createOfficeDocument(user,input):await updateOfficeDocument(user,input)},{status:input.action==="create"?201:200});}catch(error){return failure(error)}}
