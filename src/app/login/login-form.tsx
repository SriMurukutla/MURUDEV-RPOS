"use client";

import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, LockKeyhole, Mail } from "lucide-react";
import { useState } from "react";

type LoginResponse = { error?: { message?: string }; mfaRequired?: boolean; challengeToken?: string };
type DemoWorkspace = { name: string; industry: string; currency: string; email: string };

async function readLoginResponse(response: Response): Promise<LoginResponse> {
  if (!(response.headers.get("content-type") ?? "").includes("application/json")) return {};
  return (await response.json().catch(() => ({}))) as LoginResponse;
}

export function LoginForm({demos=[],demoPassword=""}:{demos?:DemoWorkspace[];demoPassword?:string}) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const body = challenge
      ? { challengeToken: challenge, code: form.get("code") }
      : { email: form.get("email"), password: form.get("password") };
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
      });
      const result = await readLoginResponse(response);
      if (!response.ok) {
        setError(result.error?.message ?? "Sign-in failed. Please try again.");
        return;
      }
      if (result.mfaRequired) {
        if (!result.challengeToken) {
          setError("The security challenge could not be started. Please try again.");
          return;
        }
        setChallenge(result.challengeToken);
        return;
      }
      // A document navigation guarantees the newly-set HTTP-only session
      // cookie is observed by the protected server layout. It also avoids a
      // stale prefetched /erp response making a successful sign-in appear to
      // do nothing.
      window.location.replace("/erp");
    } catch (cause) {
      setError(cause instanceof DOMException && cause.name === "AbortError"
        ? "Sign-in took too long. Please try again."
        : "Unable to reach RPOS. Check your connection and try again.");
    } finally {
      window.clearTimeout(timeout);
      setBusy(false);
    }
  }

  if (challenge) return <form method="post" onSubmit={submit} className="login-form" aria-busy={busy}><div><span className="eyebrow">SECURITY CHECK</span><h3>Verify it’s you</h3><p className="muted">Enter the six-digit code from your authenticator, or one unused recovery code.</p></div><label htmlFor="login-code">Authentication code</label><div className="input-wrap"><KeyRound/><input id="login-code" name="code" autoComplete="one-time-code" inputMode="numeric" placeholder="000000" autoFocus required disabled={busy}/></div>{error&&<div role="alert" className="error">{error}</div>}<button type="submit" className="primary wide" disabled={busy}>{busy?"Verifying…":"Verify and sign in"}<ArrowRight/></button><button type="button" className="text-button" disabled={busy} onClick={()=>{setChallenge("");setError("")}}><ArrowLeft/> Back to password</button></form>;

  return <form method="post" onSubmit={submit} className="login-form" aria-busy={busy}>{demos.length>0&&<label htmlFor="demo-workspace">Explore an industry workspace<select id="demo-workspace" defaultValue="" disabled={busy} onChange={event=>{const demo=demos.find(item=>item.email===event.target.value);if(!demo)return;const form=event.currentTarget.form;if(!form)return;(form.elements.namedItem("email") as HTMLInputElement).value=demo.email;(form.elements.namedItem("password") as HTMLInputElement).value=demoPassword;setError("");}}><option value="">Choose a populated business…</option>{demos.map(demo=><option key={demo.email} value={demo.email}>{demo.name} · {demo.industry} · {demo.currency}</option>)}</select></label>}<label htmlFor="login-email">Email address</label><div className="input-wrap"><Mail/><input id="login-email" name="email" type="email" autoComplete="email" defaultValue="admin@rpos.local" required disabled={busy}/></div><label htmlFor="login-password">Password</label><div className="input-wrap"><LockKeyhole/><input id="login-password" name="password" type={show?"text":"password"} autoComplete="current-password" defaultValue="RposDemo!2026" required disabled={busy}/><button type="button" className="icon-button" onClick={()=>setShow(!show)} aria-label={show?"Hide password":"Show password"} disabled={busy}>{show?<EyeOff/>:<Eye/>}</button></div>{error&&<div role="alert" className="error">{error}</div>}<button type="submit" className="primary wide" disabled={busy}>{busy?"Signing in…":"Sign in"}<ArrowRight/></button></form>;
}
