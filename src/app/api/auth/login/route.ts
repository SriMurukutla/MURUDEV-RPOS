import { completeMfaLogin, login, setSessionCookie } from "../../../../lib/auth.ts";
import { z } from "zod";

const input = z.union([
  z.object({ email: z.string().trim().email().max(254), password: z.string().min(8).max(256) }),
  z.object({ challengeToken: z.string().min(40).max(100), code: z.string().trim().min(6).max(20) }),
]);
const noStore = { "Cache-Control": "no-store" };

export async function POST(req: Request) {
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: { code: "VALIDATION", message: "Enter valid sign-in details" } }, { status: 400, headers: noStore });
  try {
    const result = "challengeToken" in parsed.data ? await completeMfaLogin(parsed.data.challengeToken, parsed.data.code) : await login(parsed.data.email, parsed.data.password);
    if (result.status === "limited") return Response.json({ error: { code: "RATE_LIMITED", message: "Too many sign-in attempts. Try again later." } }, { status: 429, headers: { ...noStore, "Retry-After": String(result.retryAfterSeconds) } });
    if (result.status === "invalid") return Response.json({ error: { code: "INVALID_CREDENTIALS", message: "The sign-in details are incorrect or expired" } }, { status: 401, headers: noStore });
    if (result.status === "mfa_required") return Response.json({ mfaRequired: true, challengeToken: result.challengeToken }, { headers: noStore });
    await setSessionCookie(result.token);
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    if ((error as { status?: number }).status === 403) return Response.json({ error: { code: "SCOPE_UNAVAILABLE", message: "This account has no available operating location. Contact an administrator." } }, { status: 403, headers: noStore });
    return Response.json({ error: { code: "SIGN_IN_UNAVAILABLE", message: "Sign-in is temporarily unavailable. Please try again." } }, { status: 500, headers: noStore });
  }
}
