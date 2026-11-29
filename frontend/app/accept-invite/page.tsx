"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AcceptInvitationPage() {
  return <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-slate-50 p-4"><p className="text-sm text-slate-500">Loading invitation…</p></main>}><AcceptInvitationForm /></Suspense>;
}

function AcceptInvitationForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const mismatch = confirmPassword.length > 0 && password !== confirmPassword;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) { setError("This invitation link is missing its token. Ask your administrator for a new link."); return; }
    if (password.length < 8) { setError("Use at least 8 characters for your password."); return; }
    if (password !== confirmPassword) { setError("The passwords do not match."); return; }
    setSaving(true);
    setError("");
    try {
      await api.post("/users/invitations/accept", { token, password });
      setAccepted(true);
    } catch (requestError) {
      const e = requestError as { userMessage?: string; response?: { data?: { error?: { message?: string } } } };
      setError(e.userMessage || e.response?.data?.error?.message || "Could not accept this invitation.");
    } finally { setSaving(false); }
  };

  return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4"><section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
    <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><ShieldCheck size={24} /></div>
    {accepted ? <><h1 className="text-2xl font-bold text-slate-950">Invitation accepted</h1><p className="mt-2 text-sm text-slate-600">Your account is active. Sign in with your email and the password you just created.</p><Button className="mt-6 w-full" onClick={() => router.push("/login")}>Continue to sign in</Button></> : <>
      <h1 className="text-2xl font-bold text-slate-950">Set your password</h1><p className="mt-2 text-sm text-slate-600">Create a password to accept your invitation and activate your account.</p>
      {!token && <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">This link has no invitation token. Ask your administrator to resend the invitation.</p>}
      <form onSubmit={submit} className="mt-6 space-y-4"><div className="space-y-2"><Label htmlFor="invite-password">Password</Label><div className="relative"><KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input id="invite-password" type="password" minLength={8} autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="pl-9" /></div></div>
        <div className="space-y-2"><Label htmlFor="invite-confirm">Confirm password</Label><Input id="invite-confirm" type="password" minLength={8} autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></div>
        {mismatch && <p className="text-sm text-rose-700">The passwords do not match.</p>}{error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        <Button type="submit" className="w-full" disabled={saving || !token || !password || !confirmPassword}>{saving && <Loader2 size={16} className="animate-spin" />} Activate account</Button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">Already activated? <Link href="/login" className="font-medium text-indigo-700 hover:underline">Sign in</Link></p>
    </>}
  </section></main>;
}
