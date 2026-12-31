import { streamRequest } from "./stream.js";
export const base = "https://smartdoc-m52p.vercel.app/api/v1";
let refreshing;
export async function request(path, body, retry = true, options = {}) {
  const pdf = body instanceof Uint8Array;
  const controller = new AbortController();
  if (options.signal?.aborted)
    throw Object.assign(Error("Stopped"), { name: "AbortError" });
  const cancel = () => controller.abort();
  options.signal?.addEventListener("abort", cancel);
  const timer = setTimeout(
    () => controller.abort(),
    pdf || path === "/chat/query" ? 310000 : 25000,
  );
  try {
    const transport = options.update
      ? streamRequest(options.update)
      : pdf && options.progress
        ? uploadTransport(options.progress)
        : fetch;
    const response = await transport(base + path, {
      credentials: "include",
      method: options.method || (body === undefined ? "GET" : "POST"),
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
      return await request(path, body, false, options);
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
    options.signal?.removeEventListener("abort", cancel);
  }
}

async function pages(path, size = 100) {
  const all = [];
  while (true) {
    const page = await request(
      path +
        (path.includes("?") ? "&" : "?") +
        "limit=" +
        size +
        "&offset=" +
        all.length,
    );
    all.push(...page);
    if (page.length < size) return all;
  }
}
export const workspaces = () => pages("/workspaces");
export const evidence = (id, page) =>
  pages(
    "/sources/" + encodeURIComponent(id) + "/pages/" + page + "/evidence",
    200,
  );
export const markdown = (id) =>
  request("/sources/" + encodeURIComponent(id) + "/markdown");
export async function gallery(id) {
  const groups = new Map();
  let offset = 0;
  while (true) {
    const data = await request(
      "/sources/images/gallery?workspace_id=" +
        encodeURIComponent(id) +
        "&limit=200&offset=" +
        offset,
    );
    let count = 0;
    for (const group of data) {
      count += group.images.length;
      if (groups.has(group.source_id))
        groups.get(group.source_id).images.push(...group.images);
      else groups.set(group.source_id, group);
    }
    if (count < 200) return [...groups.values()];
    offset += count;
  }
}

export const createSpace = (name, description = "") =>
  request("/workspaces", { name, description });
export const history = (id) =>
  pages("/chat/sessions?workspace_id=" + encodeURIComponent(id));
export async function sources(id) {
  const all = [];
  while (true) {
    const page = await request(
      "/sources/overview?workspace_id=" +
        encodeURIComponent(id) +
        "&offset=" +
        all.length,
    );
    all.push(...page.sources);
    if (!page.more || !page.sources.length) return all;
  }
}
export const messages = async (id, before) =>
  (
    await request(
      "/chat/sessions/" +
        encodeURIComponent(id) +
        "/messages?newest=true&limit=40" +
        (before ? "&before=" + encodeURIComponent(before) : ""),
    )
  ).reverse();
export function ask(space, session, question, depth, source, options = {}) {
  return request(
    "/chat/query",
    {
      workspace_id: space,
      session_id: session,
      question,
      top_k: depth,
      source_id: source?.id,
    },
    true,
    options,
  );
}
export function upload(id, name, bytes, progress) {
  if (!bytes.length || bytes.length > 4500000)
    throw new Error("Choose a non-empty PDF up to 4.5 MB.");
  return request(
    "/sources/upload?background=true&workspace_id=" +
      encodeURIComponent(id) +
      "&filename=" +
      encodeURIComponent(name),
    bytes,
    true,
    { progress },
  );
}

function uploadTransport(progress) {
  return (url, options) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", url);
      xhr.withCredentials = true;
      for (const [key, value] of Object.entries(options.headers))
        xhr.setRequestHeader(key, value);
      options.signal.addEventListener("abort", () => xhr.abort(), {
        once: true,
      });
      xhr.upload.onprogress = (event) =>
        progress(Math.min(event.loaded, options.body.byteLength));
      xhr.onerror = () =>
        reject(Error("Upload interrupted. Check Files before trying again."));
      xhr.onabort = () =>
        reject(Error("Upload timed out. Check Files before trying again."));
      xhr.onload = () =>
        resolve({
          status: xhr.status,
          ok: xhr.status >= 200 && xhr.status < 300,
          json: async () => JSON.parse(xhr.responseText),
        });
      xhr.send(options.body);
    });
}
export function remove(kind, id) {
  const routes = {
    chat: "/chat/sessions/",
    workspace: "/workspaces/",
    source: "/sources/",
  };
  if (!Object.hasOwn(routes, kind) || !id) throw Error("Select an item first.");
  return request(routes[kind] + encodeURIComponent(id), undefined, true, {
    method: "DELETE",
  });
}
export function rename(id, title) {
  return request("/chat/sessions/" + encodeURIComponent(id), { title }, true, {
    method: "PATCH",
  });
}

export async function bootstrap() {
  const result = await request(
    "/auth/session?profile=true&workspaces=true&compact=true",
  );
  return {
    user: result.user || null,
    spaces: result.workspaces || [],
    more: result.has_more,
  };
}
export async function followUpload(
  result,
  live,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
) {
  let delay = 1500;
  while (result.job_id && live()) {
    await wait(delay);
    if (!live()) return null;
    result = await request(
      "/sources/jobs/" + encodeURIComponent(result.job_id),
    );
    delay = Math.min(delay + 750, 6000);
  }
  return live() ? result : null;
}
