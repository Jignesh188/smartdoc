"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, KeyRound, MailCheck } from "lucide-react";
import { passwordRequest } from "@/lib/auth";
import { AccountLayout } from "../AccountLayout";

export default function ForgotPassword() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || sent) return;
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setError("");
    try {
      await passwordRequest("forgot-password", { email });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountLayout>
      <form onSubmit={submit} method="post">
        {sent ? (
          <header role="status">
            <span className="recovery-icon"><MailCheck aria-hidden /></span>
            <h1>Check your email</h1>
            <p>If this address has a SmartDoc password, a reset link will arrive shortly. Use the latest link within 15 minutes.</p>
          </header>
        ) : (
          <>
            <header>
              <span className="recovery-icon"><KeyRound aria-hidden /></span>
              <h1>Forgot password?</h1>
              <p>Enter your SmartDoc email to get a reset link.</p>
            </header>
            <label>Email address
              <input type="email" name="email" required placeholder="you@example.com" autoComplete="email" maxLength={160} disabled={busy} />
            </label>
            {error && <p role="alert" className="alert">{error}</p>}
            <button type="submit" disabled={busy} className="btn-ember">
              {busy ? "Sending..." : <>Send reset link <ArrowRight size={17} aria-hidden /></>}
            </button>
          </>
        )}
        {sent && <p className="recovery-note">Check your spam folder or <a href="/forgot-password">try another email</a>.</p>}
        <p className="recovery-note">Only used Google? Sign in with Google and create a password in Settings.</p>
        <a className="back-sign-in" href="/login"><ArrowLeft size={16} aria-hidden /> Back to sign in</a>
      </form>
    </AccountLayout>
  );
}
