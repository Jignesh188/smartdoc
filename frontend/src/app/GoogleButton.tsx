"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getApiUrl, passwordTooLong, rememberSignIn } from "@/lib/auth";

const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
const unavailable = "Google sign-in is unavailable. Retry or use email and password.";
type GoogleId = {
  initialize(options: {
    client_id: string;
    nonce: string;
    ux_mode: "popup";
    auto_select: false;
    callback: (result: { credential?: string }) => void;
  }): void;
  renderButton(target: HTMLElement, options: Record<string, string | number>): void;
};
type Proof = { nonce: string; credential: string };
type Props = {
  disabled: boolean;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
};

let script: Promise<GoogleId> | undefined;
function loadGoogle() {
  return script ??= new Promise<GoogleId>((resolve, reject) => {
    const tag = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      script = undefined;
      tag.remove();
      reject(new Error(unavailable));
    };
    const timer = setTimeout(fail, 15000);
    tag.src = "https://accounts.google.com/gsi/client";
    tag.async = true;
    tag.onerror = fail;
    tag.onload = () => {
      clearTimeout(timer);
      const id = (window as Window & { google?: { accounts?: { id?: GoogleId } } }).google?.accounts?.id;
      if (id) resolve(id);
      else fail();
    };
    document.head.appendChild(tag);
  });
}

async function post(path: string, proof?: Proof, password?: string) {
  const response = await fetch(getApiUrl() + "/api/v1/auth/google" + path, {
    method: "POST",
    credentials: "include",
    signal: AbortSignal.timeout(20000),
    ...(proof && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...proof, password }),
    }),
  });
  const data = await response.json().catch(() => null);
  if (!data || (!response.ok && !data.link_required)) {
    throw new Error(typeof data?.detail === "string" ? data.detail : unavailable);
  }
  return data;
}

function GoogleIcon() { return (<svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
            <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62Z"/>
            <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.85.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.95v2.33A9 9 0 0 0 9 18Z"/>
            <path fill="#FBBC05" d="M3.96 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.95a9 9 0 0 0 0 8.08Z"/>
            <path fill="#EA4335" d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58A8.65 8.65 0 0 0 9 0 9 9 0 0 0 .95 4.96l3.01 2.33C4.67 5.16 6.66 3.58 9 3.58Z"/>
          </svg>); }

export function GoogleButton({ disabled, setLoading, setError }: Props) {
  const target = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const mounted = useRef(false);
  const [last, setLast] = useState("");
  const [attempt, restart] = useState(0);
  const [failed, setFailed] = useState(false);
  const [android, setAndroid] = useState(false);
  const [picking, setPicking] = useState(false);
  const pending = useRef("");
  const [link, setLink] = useState<{ proof: Proof; email: string; error?: string } | null>(null);

  useEffect(() => {
    mounted.current = true;
    try { setLast(localStorage.getItem("smartdoc.lastSignIn") || ""); } catch { /* Optional hint. */ }
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => { busy.current = disabled; }, [disabled]);
  useEffect(() => {
    if (link && !dialog.current?.open) dialog.current?.showModal();
  }, [link]);

  const submit = useCallback(async (proof: Proof, password?: string) => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      const data = await post("", proof, password);
      if (!mounted.current) return;
      if (data.link_required) {
        setLink({ proof, email: data.email, error: password ? data.detail : undefined });
      } else if (data.user) {
        rememberSignIn("google");
        window.location.replace("/workspace");
        return;
      } else throw new Error(unavailable);
    } catch (error) {
      if (!mounted.current) return;
      setLink(null);
      setError(error instanceof Error && !(error instanceof DOMException) ? error.message : unavailable);
      restart(n => n + 1);
    }
    busy.current = false;
    setLoading(false);
  }, [setLoading, setError]);

  async function pickAccount() {
    if (picking || disabled) return;
    setPicking(true);
    setError(null);
    try {
      const { nonce, client_id } = await post("/challenge");
      if (!mounted.current) return;
      if (!nonce || client_id !== clientId) throw new Error();
      pending.current = nonce;
      const bridge = (window as Window & { ReactNativeWebView?: { postMessage(value: string): void } }).ReactNativeWebView;
      if (!bridge) throw new Error();
      bridge.postMessage("smartdoc-google:" + nonce);
    } catch {
      pending.current = "";
      setPicking(false);
      setError(unavailable);
    }
  }

  useEffect(() => {
    if (!navigator.userAgent.includes("SmartDocAndroid/2")) return;
    setAndroid(true);
    function receive(event: Event) {
      const result = (event as CustomEvent).detail;
      if (!pending.current || result?.nonce !== pending.current) return;
      pending.current = "";
      setPicking(false);
      if (result.credential) void submit(result);
      else if (result.credential !== "") setError(unavailable);
    }
    window.addEventListener("smartdoc-google", receive);
    return () => window.removeEventListener("smartdoc-google", receive);
  }, [submit, setError]);

  useEffect(() => {
    if (!picking) return;
    const timer = setTimeout(() => {
      pending.current = "";
      setPicking(false);
      setError("Google sign-in timed out. Try again.");
    }, 120000);
    return () => clearTimeout(timer);
  }, [picking, setError]);

  useEffect(() => {
    const element = target.current;
    if (!clientId || !element || link || navigator.userAgent.includes("SmartDocAndroid/2")) return;
    let active = true;
    let observer: ResizeObserver | undefined;
    let refresh: ReturnType<typeof setTimeout>;
    setFailed(false);
    async function start(id: string, container: HTMLDivElement) {
      const [google, challenge] = await Promise.all([loadGoogle(), post("/challenge")]);
      if (!active) return;
      const { nonce, client_id } = challenge;
      if (!nonce || client_id !== id) throw new Error(unavailable);
      google.initialize({
        client_id: id, nonce, ux_mode: "popup", auto_select: false,
        callback: ({ credential }) => {
          if (active && credential) void submit({ nonce, credential });
        },
      });
      let width = 0;
      const render = () => {
        const next = Math.min(400, container.clientWidth);
        if (!active || !next || next === width) return;
        width = next;
        container.replaceChildren();
        google.renderButton(container, {
          type: "standard", text: "continue_with", theme: "outline",
          size: "large", shape: "rectangular", logo_alignment: "left", width,
        });
      };
      render();
      observer = new ResizeObserver(render);
      observer.observe(container);
      refresh = setTimeout(() => restart(n => n + 1), 14 * 60 * 1000);
    }
    const begin = setTimeout(() => {
      start(clientId, element).catch(() => { if (active) setFailed(true); });
    }, 0);
    return () => {
      active = false;
      clearTimeout(begin);
      clearTimeout(refresh);
      observer?.disconnect();
      element.replaceChildren();
    };
  }, [attempt, link, submit]);

  if (!clientId) return null;
  return (
    <div className="google-auth">
      <link rel="preload" as="script" href="https://accounts.google.com/gsi/client" />
      {last === "google" && <span className="last-method">Last used</span>}
      {android && !link && (
        <button type="button" className="google-button" disabled={disabled || picking} onClick={pickAccount}>
          <GoogleIcon />
          {picking ? "Choose a Google account…" : "Continue with Google"}
        </button>
      )}
      {!android && !failed && !link && (
        <span className="google-wait" role="status" aria-label="Loading Google sign-in">
          <GoogleIcon />
          Continue with Google
        </span>
      )}
      {!android && <div ref={target} hidden={failed} inert={disabled} className="google-button" />}
      {failed && <button type="button" disabled={disabled} onClick={() => restart(n => n + 1)}>
        Google sign-in unavailable. Retry
      </button>}
      <div className="google-divider">{last === "password" ? "Email and password (last used)" : "or"}</div>
      {link && (
        <dialog ref={dialog} aria-labelledby="google-link-title"
          onCancel={event => { if (disabled) event.preventDefault(); else setLink(null); }}>
          <h2 id="google-link-title">Link your Google account</h2>
          <p>You already have a SmartDoc account for {link.email}. Enter your SmartDoc password once to link it. Next time, use Google directly.</p>
          {link.error && <p className="alert" role="alert">{link.error}</p>}
          <label>SmartDoc password
            <input type="password" autoComplete="current-password" disabled={disabled}
              onKeyDown={event => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  dialog.current?.querySelector("button")?.click();
                }
              }} />
          </label>
          <button type="button" className="btn-ember" disabled={disabled} onClick={() => {
            const input = dialog.current?.querySelector("input");
            if (!input) return;
            if (!input.value || passwordTooLong(input.value)) {
              setLink({ ...link, error: "Enter your password (up to 72 bytes)." });
              return;
            }
            void submit(link.proof, input.value);
            input.value = "";
          }}>Link and sign in</button>
          <a href="/forgot-password">Forgot password?</a>
          <button type="button" disabled={disabled} onClick={() => setLink(null)}>Cancel</button>
        </dialog>
      )}
    </div>
  );
}
