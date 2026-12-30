import test from "node:test";
import assert from "node:assert/strict";
import * as api from "./src/services/api.js";
import { requireAccount } from "./src/services/access.js";
test("only signed-in users can submit a draft or open the file picker", () => {
  const prompts = [];
  for (const action of ["question", "upload"]) {
    assert.equal(
      requireAccount(null, action, (x) => prompts.push(x)),
      false,
    );
    assert.equal(
      requireAccount({ id: "user" }, action, (x) => prompts.push(x)),
      true,
    );
  }
  assert.deepEqual(prompts, ["question", "upload"]);
});

function mock(t, data) {
  return t.mock.method(globalThis, "fetch", async () => Response.json(data))
    .mock;
}
test("guest session has no workspace requests", async (t) => {
  const requests = mock(t, { authenticated: false });
  assert.equal(await api.restore(), null);
  assert.equal(requests.callCount(), 1);
});
test("PDF body is binary with encoded filename", async (t) => {
  const requests = mock(t, { id: "pdf" });
  const bytes = new Uint8Array([37, 80, 68, 70]);
  await api.upload("w", "A & B.pdf", bytes);
  const [url, options] = requests.calls[0].arguments;
  assert.equal(new URL(url).searchParams.get("filename"), "A & B.pdf");
  assert.equal(options.body, bytes);
  assert.equal(options.headers["Content-Type"], "application/pdf");
  assert.throws(() => api.upload("w", "big.pdf", new Uint8Array(4500001)));
  assert.equal(requests.callCount(), 1);
});
test("chat includes session, workspace and selected source", async (t) => {
  const requests = mock(t, { session_id: "s" });
  await api.ask("w", "s", "Explain", 6, { id: "pdf" });
  const [, options] = requests.calls[0].arguments;
  assert.equal(options.credentials, "include");
  assert.deepEqual(JSON.parse(options.body), {
    workspace_id: "w",
    session_id: "s",
    question: "Explain",
    top_k: 6,
    source_id: "pdf",
  });
});
test("latest messages display in reading order", async (t) => {
  mock(t, [{ id: 2 }, { id: 1 }]);
  assert.deepEqual(await api.messages("s"), [{ id: 1 }, { id: 2 }]);
});

test("item operations only address the selected row", async (t) => {
  const calls = mock(t, { status: "ok" });
  for (const [kind, resource] of [
    ["chat", "chat/sessions"],
    ["source", "sources"],
    ["workspace", "workspaces"],
  ]) {
    await api.remove(kind, "one");
    const [url, opts] = calls.calls.at(-1).arguments;
    assert.equal(url, api.base + "/" + resource + "/one");
    assert.equal(opts.method, "DELETE");
  }
  await api.rename("one", "Updated");
  const [, options] = calls.calls.at(-1).arguments;
  assert.equal(options.method, "PATCH");
  assert.deepEqual(JSON.parse(options.body), { title: "Updated" });
  assert.throws(() => api.remove("unknown", "one"));
});
test("upload reports actual bytes and waits for indexing response", async (t) => {
  const progress = [];
  globalThis.XMLHttpRequest = class {
    upload = {};
    open(method) {
      assert.equal(method, "POST");
    }
    setRequestHeader() {}
    send(data) {
      assert.equal(this.withCredentials, true);
      this.upload.onprogress({ loaded: 2 });
      this.upload.onprogress({ loaded: data.byteLength });
      this.status = 200;
      this.responseText = JSON.stringify({ status: "indexed" });
      this.onload();
    }
  };
  t.after(() => delete globalThis.XMLHttpRequest);
  assert.equal(
    (
      await api.upload("w", "sample.pdf", new Uint8Array(8), (n) =>
        progress.push(n),
      )
    ).status,
    "indexed",
  );
  assert.deepEqual(progress, [2, 8]);
});
test("retrieve links and PDFs from successive overview pages", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const offset = new URL(url).searchParams.get("offset");
    return Response.json({
      sources: [{ source_type: offset === "0" ? "pdf" : "url" }],
      more: offset === "0",
    });
  });
  assert.deepEqual(
    (await api.sources("w")).map((s) => s.source_type),
    ["pdf", "url"],
  );
});

import { decoder } from "./src/services/stream.js";
test("stream reassembles split lines and emits the final turn", () => {
  const seen = [];
  const read = decoder((value) => seen.push(value));
  const event = (text) => JSON.stringify({ type: "delta", text }) + "\n";
  const done = { session_id: "s", assistant_message: { content: "Hello" } };
  const parts = event("He") + event("llo");
  read(parts.slice(0, 10));
  read(parts.slice(10, event("He").length));
  read(parts.slice(event("He").length));
  assert.deepEqual(
    read(JSON.stringify({ type: "done", data: done }), true),
    done,
  );
  assert.deepEqual(seen, ["He", "Hello"]);
});
test("stream rejects incomplete answers and handles server errors", () => {
  assert.throws(() => decoder(() => {})("", true), /ended early/);
  assert.throws(
    () =>
      decoder(() => {})(
        JSON.stringify({ type: "error", detail: "Missing source" }),
        true,
      ),
    /Missing source/,
  );
});
test("stop interrupts an in-flight response", async (t) => {
  globalThis.XMLHttpRequest = class {
    open() {}
    setRequestHeader() {}
    send() {}
    abort() {
      this.onabort();
    }
  };
  t.after(() => delete globalThis.XMLHttpRequest);
  const task = new AbortController();
  const pending = api.ask("w", null, "why", 8, null, {
    signal: task.signal,
    update: () => {},
  });
  task.abort();
  await assert.rejects(pending, { name: "AbortError" });
});
test("page, link and older history queries encode exact source and cursor", async (t) => {
  const calls = mock(t, []);
  await api.evidence("doc", 3);
  await api.markdown("link");
  await api.messages("s", "m+1");
  assert.match(calls.calls[0].arguments[0], /doc\/pages\/3\/evidence/);
  assert.ok(calls.calls[1].arguments[0].endsWith("/sources/link/markdown"));
  assert.ok(calls.calls[2].arguments[0].endsWith("before=m%2B1"));
});
test("gallery merges multiple batches from one document", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json([
      {
        source_id: "doc",
        images: Array(
          new URL(url).searchParams.get("offset") === "0" ? 200 : 1,
        ).fill({}),
      },
    ]),
  );
  assert.equal((await api.gallery("w"))[0].images.length, 201);
});

import { restoreDepth, levels } from "./src/services/depth.js";
test("upgrade recovers from saved Deep without clearing unrelated storage", () => {
  assert.equal(restoreDepth(null, "Deep"), "Balanced");
  assert.equal(restoreDepth(null, "Quick"), "Quick");
  assert.equal(restoreDepth(null, null), "Balanced");
  assert.equal(restoreDepth("__proto__", "Deep"), "Balanced");
});
test("new selections survive restarts and preserve retrieval settings", () => {
  for (const [mode, count] of [
    ["Quick", 3],
    ["Balanced", 6],
    ["Deep", 8],
  ]) {
    assert.equal(restoreDepth(mode, "Deep"), mode);
    assert.equal(levels[mode], count);
  }
});
