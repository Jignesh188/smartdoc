import type { ChatSessionItem, RetrievedChunk } from "@/types";

// Preserve code verbatim, including things that look like citations or emphasis.
export function normalizeAiMarkdown(
  raw: string, citations: ReadonlyMap<number, RetrievedChunk> = new Map(), streaming = false,
): string {
  const code = /(^ *```[^\n]*\n[\s\S]*?(?:^ *```[ \t]*$|(?![\s\S]))|^ *~~~[^\n]*\n[\s\S]*?(?:^ *~~~[ \t]*$|(?![\s\S]))|`+[^`\n]+`+)/gm;
  return raw.split(code).map((part, i, parts) => {
    if (i % 2) return part;
    let text = normalizeProse(part, citations)
      .replace(/\$([a-zA-Z0-9 ]*)\\times\s*([a-zA-Z0-9 ]*)\$/g, "$1×$2")
      .replace(/(^|\n)[ \t]*--[ \t]+(?=\S)/g, "$1- ")
      // Vision captions often flatten an entire list into one paragraph.
      .replace(/(\*\*|[.:;!?])[\t ]+(?:\*|--?)[\t ]+(?=\*\*|["“])/g, "$1\n- ")
      .replace(/(\*\*[^*\n]+\*\*)[ \t]+\*[ \t]+(?=\S)/g, "$1\n- ");
    if (streaming && i === parts.length - 1) {
      // Close incomplete emphasis for display only. Never mutate stored text.
      text = text.replace(/((?:^|[\s(])\*\*[^\s*][^*\n]*)\*$/, "$1**").replace(/((?:^|[\s(])__[^\s_][^_\n]*)_$/, "$1__");
      const line = text.slice(text.lastIndexOf("\n") + 1);
      const open = line.match(/(?:^|[\s(])(\*\*|__|\*|_)([^\s*_][^*_\n]*)$/);
      if (open) text = text.trimEnd() + open[1];
      else if (/(?:^|\s)(?:\*{1,2}|_{1,2})$/.test(line)) text = text.replace(/[*_]+$/, "");
    }
    return text;
  }).join("");
}

function normalizeProse(raw: string, citations: ReadonlyMap<number, RetrievedChunk>): string {
  if (!raw) return "";
  let text = raw
    // Normalize full-width citation brackets like 【1】 or 【1, 3】
    .replace(/【(\d+(?:\s*,\s*\d+)*)】/g, (_, nums: string) =>
      nums
        .split(",")
        .map((n) => `[${n.trim()}]`)
        .join(" "),
    )
    // Expand comma-separated numeric citations like [1, 2] -> [1] [2]
    .replace(/\[(\d+(?:\s*,\s*\d+)+)\]/g, (_, nums: string) =>
      nums
        .split(",")
        .map((n) => `[${n.trim()}]`)
        .join(" "),
    )
    // Unescape accidental markdown escapes
    .replace(/\\([*_#])/g, "$1")
    // Restrict fixes to opening delimiters so "bold and bold" keeps its spaces.
    .replace(/(^|[\s(])\*\*[ \t]+([^\n*]+?)[ \t]+\*\*(?=$|[\s.,:;!?)])/g, "$1**$2**")
    .replace(/(^|[\s(])__[ \t]+([^\n_]+?)[ \t]+__(?=$|[\s.,:;!?)])/g, "$1__$2__");

  if (citations.size > 0) {
    text = text.replace(/\[(\d+)\](?!\()/g, (match, numStr: string) => {
      const n = Number(numStr);
      if (citations.has(n)) {
        return `[${n}](#cite-${n})`;
      }
      return match;
    });
  }
  return text;
}

export function groupSessionsByDate(
  sessions: ChatSessionItem[],
): { label: string; items: ChatSessionItem[] }[] {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const startOfLast7Days = startOfToday - 7 * 86400000;

  const groups: Record<string, ChatSessionItem[]> = {
    Today: [],
    Yesterday: [],
    "Previous 7 Days": [],
    Older: [],
  };

  for (const s of sessions) {
    const ts = new Date(s.updated_at || s.created_at).getTime();
    if (ts >= startOfToday) groups.Today.push(s);
    else if (ts >= startOfYesterday) groups.Yesterday.push(s);
    else if (ts >= startOfLast7Days) groups["Previous 7 Days"].push(s);
    else groups.Older.push(s);
  }

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({ label, items }));
}
