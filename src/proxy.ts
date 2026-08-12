import {NextRequest,NextResponse} from "next/server";
import {isTrustedMutation} from "@/lib/request-security";

export function proxy(request:NextRequest){
  if(!isTrustedMutation({
    method:request.method,
    origin:request.headers.get("origin"),
    fetchSite:request.headers.get("sec-fetch-site"),
    expectedOrigin:request.nextUrl.origin
  }))return NextResponse.json({error:{code:"CROSS_SITE_REQUEST",message:"Cross-site requests are not allowed"}},{status:403,headers:{"Cache-Control":"no-store"}});
  return NextResponse.next();
}

export const config={matcher:"/api/:path*"};
