"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Circle, Eye, EyeOff, ArrowUpRight } from "lucide-react";
import { GoogleButton } from "../GoogleButton";
import { AccountLayout } from "../AccountLayout";
import { PolicyLinks } from "../PolicyLinks";
import { getApiUrl, passwordTooLong, rememberSignIn } from "@/lib/auth";

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [confirm, setConfirm] = useState("");
  const checks = {
    length: Array.from(password).length >= 8,
    upper: /\p{Uppercase}/u.test(password),
    lower: /\p{Lowercase}/u.test(password),
    digit: /\p{Decimal_Number}/u.test(password),
  };

  const [visible, show] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!checks.length || !checks.upper || !checks.lower || !checks.digit) {
      setError("Please satisfy all password requirements.");
      return;
    }

    if (passwordTooLong(password)) {
      setError(
        "Password must be at most 72 UTF-8 bytes. Some characters use multiple bytes.",
      );
      return;
    }

    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/v1/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          full_name: cleanName,
          website: String(new FormData(e.currentTarget as HTMLFormElement).get("website") ?? ""),
          email: cleanEmail,
          password,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!data || (res.ok && !data.user)) {
        throw new Error("Sign-in service unavailable. Please try again.");
      }
      if (!res.ok) {
        const detail =
          typeof data.detail === "string"
            ? data.detail
            : Array.isArray(data.detail)
              ? data.detail[0]?.msg || "Registration failed."
              : "Registration failed.";
        throw new Error(detail);
      }

      rememberSignIn("password");
      window.location.replace("/workspace");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create account.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AccountLayout>
      <form onSubmit={handleSubmit}>
        <input
          name="website"
          autoComplete="off"
          tabIndex={-1}
          aria-hidden="true"
          style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px", opacity: 0, pointerEvents: "none" }}
        />
        <header>
          <h1>Create your account</h1>
        </header>
        <GoogleButton disabled={loading} setLoading={setLoading} setError={setError} />
        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}
        <label>
          Full name
          <input
            required
            autoComplete="name"
            placeholder="Your full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </label>
        <label>
          Email address
          <input
            required
            autoComplete="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <div>
          <label htmlFor="password">Password</label>
          <div className="secret">
            <input
              id="password"
              required
              autoComplete="new-password"
              type={visible ? "text" : "password"}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => show(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>
        <div className="rules">
          {Object.values(checks).map((ok, i) => (
            <span key={i} className={ok ? "ready" : ""}>
              {ok ? <Check /> : <Circle />}
              {
                [
                  "8+ characters",
                  "Uppercase letter",
                  "Lowercase letter",
                  "One number",
                ][i]
              }
            </span>
          ))}
        </div>
        <label>
          Confirm password
          <input
            required
            type={visible ? "text" : "password"}
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Repeat your password"
          />
        </label>
        <button className="btn-ember" type="submit" disabled={loading}>
          {loading ? "Please wait…" : "Create account"}
          <ArrowUpRight size={17} aria-hidden="true" />
        </button>
        <div className="account-policies"><PolicyLinks /></div>
        <p className="center">
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </form>
    </AccountLayout>
  );
}
