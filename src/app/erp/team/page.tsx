import {requirePermission,session} from "@/lib/auth";
import {tenantAccess} from "@/lib/features";
import {BUSINESS_ROLES,listUsers} from "@/lib/users";
import {TeamManager} from "./team-manager";
export default async function TeamPage(){const user=requirePermission(await session(),"admin.manage"),access=await tenantAccess(user);return <main className="page"><TeamManager initialUsers={await listUsers(user) as never} roles={BUSINESS_ROLES} seats={{used:access.subscription.activeUsers,limit:access.subscription.seatLimit}} currentUserId={user.id}/></main>}
