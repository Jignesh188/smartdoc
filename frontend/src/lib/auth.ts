import { getApiUrl } from "../config/api";
export { getApiUrl };

export function passwordTooLong(password: string): boolean {
  return new TextEncoder().encode(password).length > 72;
}

export async function refreshSession(): Promise<boolean> {
  try {
    const res = await fetch(`${getApiUrl()}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (res.status === 401 || res.status === 403) {
      window.dispatchEvent(new Event("smartdoc-session-ended"));
      return false;
    }
    return res.ok;
  } catch {
    // Keep current session cookie if refresh is temporarily unreachable.
    return false;
  }
}

export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, credentials: init.credentials ?? "include" });
  if (res.status === 401 || res.status === 403) {
    window.dispatchEvent(new Event("smartdoc-session-ended"));
  }
  return res;
}

export async function logoutSession(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${getApiUrl()}/api/v1/auth/logout`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      signal: controller.signal,
    });
    return res.ok || res.status === 401;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function rememberSignIn(method: "google" | "password") {
  try {
    localStorage.setItem("smartdoc.lastSignIn", method);
  } catch { /* Storage may be disabled. */ }
}

export async function passwordRequest(action: "forgot-password" | "reset-password" | "create-password", body: Record<string, string>) {
  const send = action === "create-password" ? authFetch : fetch;
  const response = await send(getApiUrl() + "/api/v1/auth/" + action, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.status) {
    throw new Error(typeof data?.detail === "string" ? data.detail :
      data?.detail?.[0]?.msg ?? "Unable to complete your request. Please try again.");
  }
}
