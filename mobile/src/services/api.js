export const base = "https://smartdoc-m52p.vercel.app/api/v1";
let refreshing;
export async function request(path, body, retry = true) {
  const pdf = body instanceof Uint8Array;
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    pdf || path === "/chat/query" ? 310000 : 25000,
  );
  try {
    const response = await fetch(base + path, {
      credentials: "include",
      method: body === undefined ? "GET" : "POST",
      headers: {
        Accept: "application/json",
        ...(body !== undefined
          ? { "Content-Type": pdf ? "application/pdf" : "application/json" }
          : {}),
      },
      body: pdf ? body : JSON.stringify(body),
      signal: controller.signal,
    });
    if (response.status === 401 && retry && !path.startsWith("/auth/")) {
      refreshing ??= request("/auth/refresh", {}, false).finally(() => {
        refreshing = null;
      });
      await refreshing;
      return request(path, body, false);
    }
    const data = await response.json().catch(() => null);
    if (data?.link_required && path === "/auth/google") return data;
    if (!response.ok || !data) {
      const error = new Error(
        typeof data?.detail === "string"
          ? data.detail
          : data?.detail?.[0]?.msg ||
              "Could not complete this request. Please try again.",
      );
      error.expired =
        response.status === 401 &&
        (path === "/auth/refresh" ||
          path === "/auth/logout" ||
          !path.startsWith("/auth/"));
      throw error;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}
export async function restore() {
  const session = await request("/auth/session?profile=true");
  return session.user ?? null;
}
export const workspaces = () => request("/workspaces");
export const createSpace = (name) => request("/workspaces", { name });
export const history = (id) =>
  request("/chat/sessions?workspace_id=" + encodeURIComponent(id));
export const sources = async (id) =>
  (await request("/sources/overview?workspace_id=" + encodeURIComponent(id)))
    .sources;
export const messages = async (id) =>
  (
    await request(
      "/chat/sessions/" + encodeURIComponent(id) + "/messages?newest=true",
    )
  ).reverse();
export function ask(space, session, question, depth, source) {
  return request("/chat/query", {
    workspace_id: space,
    session_id: session,
    question,
    top_k: depth,
    source_id: source?.id,
  });
}
export function upload(id, name, bytes) {
  if (!bytes.length || bytes.length > 4500000)
    throw new Error("Choose a non-empty PDF up to 4.5 MB.");
  return request(
    "/sources/upload?workspace_id=" +
      encodeURIComponent(id) +
      "&filename=" +
      encodeURIComponent(name),
    bytes,
  );
}
