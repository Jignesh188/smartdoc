"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, ArrowUpRight } from "lucide-react";
import { GoogleButton } from "../GoogleButton";
import { AccountLayout } from "../AccountLayout";
import { getApiUrl, passwordTooLong, rememberSignIn } from "@/lib/auth";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (
      new URLSearchParams(window.location.search).get("logout") ===
      "unconfirmed"
    ) {
      setError(
        "Signed out on this tab. The server could not confirm session revocation.",
      );
      window.history.replaceState(window.history.state, "", "/login");
    }
  }, []);

  const [visible, show] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    if (passwordTooLong(password)) {
      setError(
        "Password must be at most 72 UTF-8 bytes. Some characters use multiple bytes.",
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${getApiUrl()}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: cleanEmail, password }),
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
              ? data.detail[0]?.msg || "Invalid credentials."
              : "Sign in failed.";
        throw new Error(detail);
      }

      rememberSignIn("password");
      window.location.replace("/workspace");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AccountLayout>
      <form onSubmit={handleSubmit}>
        <header>
          <h1>Welcome back</h1>
          <p>Sign in to your workspace.</p>
        </header>
        <GoogleButton disabled={loading} setLoading={setLoading} setError={setError} />
        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}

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
          <div className="password-heading">
            <label htmlFor="password">Password</label>
            <Link href="/forgot-password">Forgot password?</Link>
          </div>
          <div className="secret">
            <input
              id="password"
              required
              autoComplete="current-password"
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

        <button className="btn-ember" type="submit" disabled={loading}>
          {loading ? "Please wait…" : "Sign in"}
          <ArrowUpRight size={17} aria-hidden="true" />
        </button>
        <p className="center">
          New to SmartDoc? <Link href="/register">Create account</Link>
        </p>
      </form>
    </AccountLayout>
  );
}
