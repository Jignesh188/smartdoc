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
