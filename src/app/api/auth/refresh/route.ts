import {refreshSession,setSessionCookie} from "@/lib/auth";
import {cookies} from "next/headers";

export async function POST(){
  const token=(await cookies()).get("rpos_session")?.value;
  if(!token)return Response.json({error:{code:"UNAUTHORIZED",message:"Authentication required"}},{status:401,headers:{"Cache-Control":"no-store"}});
  try{
    const replacement=await refreshSession(token);
    if(!replacement)return Response.json({error:{code:"UNAUTHORIZED",message:"Session is no longer valid"}},{status:401,headers:{"Cache-Control":"no-store"}});
    await setSessionCookie(replacement);
    return Response.json({ok:true},{headers:{"Cache-Control":"no-store"}});
  }catch(error){
    if(error instanceof Error&&/Concurrent data change/.test(error.message))return Response.json({error:{code:"SESSION_ALREADY_REFRESHED",message:"Session has already been refreshed"}},{status:409,headers:{"Cache-Control":"no-store"}});
    throw error;
  }
}
