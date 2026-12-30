"use client";

import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AccountLayout } from "../AccountLayout";
import { PasswordForm } from "@/components/PasswordForm";

export default function ResetPassword() {
  const [token, setToken] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const value = window.location.hash.slice(1);
    setToken(previous => previous ?? (/^usr_[a-f0-9]{16}\.[A-Za-z0-9_-]{43}$/.test(value) ? value : ""));
    window.history.replaceState(window.history.state, "", "/reset-password");
  }, []);

  return (
    <AccountLayout>
      <div className="reset-panel">
        {done ? (
          <header role="status"><h1>Password reset</h1><p>Sign in with your new password.</p></header>
        ) : token ? (
          <PasswordForm token={token} onSuccess={() => { setToken(""); setDone(true); }} />
        ) : token === "" ? <p role="alert">This reset link is missing or invalid.</p> : null}
        {!done && <a href="/forgot-password">Request a new link</a>}
        <a className="back-sign-in" href="/login"><ArrowLeft size={16} aria-hidden /> Back to sign in</a>
      </div>
    </AccountLayout>
  );
}
