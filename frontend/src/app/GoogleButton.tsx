"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getApiUrl, passwordTooLong } from "@/lib/auth";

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

export function GoogleButton({ disabled, setLoading, setError }: Props) {
  const target = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const mounted = useRef(false);
  const [attempt, restart] = useState(0);
  const [failed, setFailed] = useState(false);
  const [link, setLink] = useState<{ proof: Proof; email: string; error?: string } | null>(null);

  useEffect(() => {
    mounted.current = true;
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

  useEffect(() => {
    const element = target.current;
    if (!clientId || !element || link) return;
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
          type: "standard", text: "continue_with", theme: "filled_black",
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
      <div ref={target} hidden={failed} inert={disabled} className="google-button" />
      {failed && <button type="button" disabled={disabled} onClick={() => restart(n => n + 1)}>
        Google sign-in unavailable. Retry
      </button>}
      <div className="google-divider">or</div>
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
          <button type="button" disabled={disabled} onClick={() => setLink(null)}>Cancel</button>
        </dialog>
      )}
    </div>
  );
}
