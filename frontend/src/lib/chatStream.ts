import type { ChatMessageItem } from "@/types";

type Answer = { session_id: string; assistant_message: ChatMessageItem };
type ChatEvent =
  | { type: "delta"; text: string }
  | { type: "done"; data: Answer }
  | { type: "error"; detail: string };

export async function readAnswer(
  response: Response,
  onText: (text: string) => void,
): Promise<Answer> {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(
      typeof body?.detail === "string" ? body.detail : "Could not start the answer. Please retry.",
    );
  }
  if (!response.headers.get("content-type")?.includes("application/x-ndjson")) {
    return response.json();
  }
  if (!response.body) throw new Error("The answer stream was empty.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? "\n" : value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const event: ChatEvent = JSON.parse(line);
        if (event.type === "error") throw new Error(event.detail);
        if (event.type === "done") return event.data;
        if (event.type === "delta") {
          text += event.text;
          onText(text);
        }
      }
      if (done) throw new Error("The answer was interrupted. Please retry.");
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

// Keep reading the network while pacing visible updates. Some proxies deliver
// several NDJSON records (or the entire answer) in one browser read.
export async function streamAnswer(
  response: Response, onText: (text: string) => void, signal: AbortSignal,
): Promise<Answer> {
  let target = "";
  let shown = 0;
  let finalStep = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let finish: (() => void) | undefined;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stop = () => {
    clearTimeout(timer);
    finish?.();
  };
  const tick = () => {
    timer = undefined;
    if (signal.aborted) return stop();
    const remaining = target.length - shown;
    if (remaining > 0) {
      const step = finalStep || Math.max(4, Math.ceil(remaining / 16));
      let end = reduced || document.hidden ? target.length : Math.min(shown + step, target.length);
      // Don't split a UTF-16 surrogate pair.
      if (end < target.length && /[\uD800-\uDBFF]/.test(target[end - 1])) end++;
      shown = end;
      onText(target.slice(0, shown));
    }
    if (shown < target.length) timer = setTimeout(tick, 32);
    else finish?.();
  };
  const enqueue = (text: string) => {
    if (signal.aborted) return;
    target = text;
    if (timer === undefined) timer = setTimeout(tick, 0);
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    const answer = await readAnswer(response, enqueue);
    const final = answer.assistant_message.content;
    if (!signal.aborted && !reduced && !document.hidden && final.startsWith(target) && final.length > shown) {
      await new Promise<void>((resolve) => {
        finalStep = Math.max(4, Math.ceil((final.length - shown) / 45));
        finish = resolve;
        enqueue(final);
      });
    }
    return answer;
  } finally {
    signal.removeEventListener("abort", stop);
    clearTimeout(timer);
  }
}
