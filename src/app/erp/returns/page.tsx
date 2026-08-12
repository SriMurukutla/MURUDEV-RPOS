import {session} from "@/lib/auth";
import {listReturnableSales} from "@/lib/returns";
import {ReturnManager} from "./return-manager";
import {requireFeaturePage} from "@/lib/features";
export default async function Page(){const u=await requireFeaturePage((await session())!,"returns");return <main className="page"><ReturnManager initialSales={await listReturnableSales(u) as never}/></main>;}
