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
