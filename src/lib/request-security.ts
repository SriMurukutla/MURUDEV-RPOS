const SAFE_METHODS=new Set(["GET","HEAD","OPTIONS"]);

export type RequestSecurityInput={
  method:string;
  origin:string|null;
  fetchSite:string|null;
  expectedOrigin:string;
};

export function addressedOrigin(headers:{get(name:string):string|null},fallbackOrigin:string){
  const forwardedHost=headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host=forwardedHost||headers.get("host");
  if(!host)return fallbackOrigin;
  const fallback=new URL(fallbackOrigin);
  const forwardedProto=headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return `${forwardedProto||fallback.protocol.replace(":","")}://${host}`;
}

/**
 * Reject browser requests that could use an ambient session cookie across
 * origins. Requests without browser metadata remain available to same-origin
 * deployments and non-browser clients; API authentication and authorization
 * are still enforced by each handler.
 */
export function isTrustedMutation(input:RequestSecurityInput){
  if(SAFE_METHODS.has(input.method.toUpperCase()))return true;
  if(input.fetchSite?.toLowerCase()==="cross-site")return false;
  if(!input.origin)return true;
  try{return new URL(input.origin).origin===new URL(input.expectedOrigin).origin;}catch{return false;}
}
