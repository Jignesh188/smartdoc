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
