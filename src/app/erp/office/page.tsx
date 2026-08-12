import {session} from "@/lib/auth";
import {requireFeaturePage} from "@/lib/features";
import {listOfficeDocuments} from "@/lib/office";
import {OfficeWorkspace} from "./workspace";
export default async function Page(){const user=await requireFeaturePage((await session())!,"office");return <main className="page office-page"><OfficeWorkspace initialDocuments={await listOfficeDocuments(user)}/></main>}
