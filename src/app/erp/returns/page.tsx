import {session} from "@/lib/auth";
import {listReturnableSales} from "@/lib/returns";
import {ReturnManager} from "./return-manager";
export default async function Page(){const u=(await session())!;return <main className="page"><ReturnManager initialSales={await listReturnableSales(u) as never}/></main>;}
