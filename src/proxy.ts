import {NextRequest,NextResponse} from "next/server";
import {addressedOrigin,isTrustedMutation} from "@/lib/request-security";

export function proxy(request:NextRequest){
  // nextUrl may retain the server's bind hostname (for example 0.0.0.0) even
  // when the browser opened the preview at 127.0.0.1. The Host header is the
  // origin the browser actually addressed and is therefore the correct value
  // for same-origin mutation checks behind local preview/proxy bindings.
  const expectedOrigin=addressedOrigin(request.headers,request.nextUrl.origin);
  if(!isTrustedMutation({
    method:request.method,
    origin:request.headers.get("origin"),
    fetchSite:request.headers.get("sec-fetch-site"),
    expectedOrigin
  }))return NextResponse.json({error:{code:"CROSS_SITE_REQUEST",message:"Cross-site requests are not allowed"}},{status:403,headers:{"Cache-Control":"no-store"}});
  return NextResponse.next();
}

export const config={matcher:"/api/:path*"};
