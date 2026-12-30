"use client";

import { useState, type FormEvent } from "react";
import { passwordRequest, passwordTooLong } from "@/lib/auth";

type Props = ({ userId: string; token?: never } | { token: string; userId?: never }) & {
  onSuccess: () => void;
};

export function PasswordForm({ userId, token, onSuccess }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get("password") ?? "");
    if (password !== fields.get("confirm")) return setError("Passwords do not match.");
    if (passwordTooLong(password)) return setError("Password must be at most 72 UTF-8 bytes.");
    if (Array.from(password).length < 8 || !/\p{Lu}/u.test(password) ||
        !/\p{Ll}/u.test(password) || !/\p{Nd}/u.test(password)) {
      return setError("Use at least 8 characters with uppercase, lowercase and a number.");
    }
    setBusy(true);
    setError("");
    try {
      if (token !== undefined) await passwordRequest("reset-password", { token, password });
      else await passwordRequest("create-password", { user_id: userId, password });
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="password-fields" onSubmit={submit} method="post">
      {token && <header><h1>Reset password</h1><p>Choose a new password for SmartDoc.</p></header>}
      <label>New password
        <input name="password" type="password" required autoComplete="new-password" minLength={8} disabled={busy} />
      </label>
      <small>At least 8 characters, including uppercase, lowercase and a number.</small>
      <label>Confirm password
        <input name="confirm" type="password" required autoComplete="new-password" disabled={busy} />
      </label>
      {error && <p className="alert" role="alert">{error}</p>}
      <button className={token ? "btn-ember" : "primary"} type="submit" disabled={busy}>
        {busy ? "Saving..." : token ? "Reset password" : "Create password"}
      </button>
    </form>
  );
}
