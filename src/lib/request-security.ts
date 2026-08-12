const SAFE_METHODS=new Set(["GET","HEAD","OPTIONS"]);

export type RequestSecurityInput={
  method:string;
  origin:string|null;
  fetchSite:string|null;
  expectedOrigin:string;
};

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
