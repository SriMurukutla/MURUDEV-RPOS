import {createHmac,randomBytes} from "node:crypto";

const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function newMfaSecret(){return randomBytes(20).toString("hex");}

function hotp(secret:string,counter:number){const key=Buffer.from(secret,"hex"),message=Buffer.alloc(8);message.writeBigUInt64BE(BigInt(counter));const digest=createHmac("sha1",key).update(message).digest(),offset=digest[19]&15;return String((digest.readUInt32BE(offset)&0x7fffffff)%1_000_000).padStart(6,"0");}

export function totp(secret:string,at=Date.now()){return hotp(secret,Math.floor(at/30_000));}

export function verifyTotp(secret:string,code:string,at=Date.now()){if(!/^\d{6}$/.test(code))return false;return [-1,0,1].some(window=>totp(secret,at+window*30_000)===code);}

export function base32(secret:string){let bits="",result="";for(const byte of Buffer.from(secret,"hex"))bits+=byte.toString(2).padStart(8,"0");for(let i=0;i<bits.length;i+=5)result+=alphabet[parseInt(bits.slice(i,i+5).padEnd(5,"0"),2)];return result;}

export function provisioningUri(secret:string,email:string,issuer="RPOS"){return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${base32(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;}

export function newRecoveryCodes(){return Array.from({length:8},()=>randomBytes(5).toString("hex").toUpperCase());}
