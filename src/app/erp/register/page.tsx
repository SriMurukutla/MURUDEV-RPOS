import {requirePermission,session} from "@/lib/auth";
import {registerShiftSnapshot} from "@/lib/registers";
import {RegisterManager} from "./register-manager";

export default async function RegisterPage(){
  const u=requirePermission(await session(),"register.manage"),snapshot=await registerShiftSnapshot(u);
  return <main className="page"><RegisterManager initial={{registers:snapshot.registers as never[],activeShift:(snapshot.activeShift as never)??null,movements:snapshot.movements as never[]}}/></main>;
}
