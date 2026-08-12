import test from "node:test";
import assert from "node:assert/strict";
import {addressedOrigin,isTrustedMutation} from "../src/lib/request-security.ts";

const check=(method:string,origin:string|null,fetchSite:string|null)=>isTrustedMutation({method,origin,fetchSite,expectedOrigin:"https://erp.example.com"});

test("safe methods do not require origin metadata",()=>assert.equal(check("GET","https://attacker.example","cross-site"),true));
test("same-origin mutations are accepted",()=>assert.equal(check("POST","https://erp.example.com","same-origin"),true));
test("cross-site browser mutations are rejected even without Origin",()=>assert.equal(check("DELETE",null,"cross-site"),false));
test("foreign and malformed origins are rejected",()=>{
  assert.equal(check("POST","https://attacker.example","cors"),false);
  assert.equal(check("POST","not a url",null),false);
});
test("non-browser clients can omit browser metadata",()=>assert.equal(check("POST",null,null),true));
test("the addressed host determines origin behind wildcard and forwarded bindings",()=>{
  assert.equal(addressedOrigin(new Headers({host:"127.0.0.1:3000"}),"http://0.0.0.0:3000"),"http://127.0.0.1:3000");
  assert.equal(addressedOrigin(new Headers({host:"internal:3000","x-forwarded-host":"erp.example.com","x-forwarded-proto":"https"}),"http://internal:3000"),"https://erp.example.com");
});
