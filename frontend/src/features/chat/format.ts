import type { ChatSessionItem, RetrievedChunk } from "@/types";

export function normalizeAiMarkdown(raw: string, citations: ReadonlyMap<number, RetrievedChunk>): string {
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
    // Fix spaces inside bold/underline markers like ** text ** -> **text**
    .replace(/\*\*\s+([^\n*]+?)\s+\*\*/g, "**$1**")
    .replace(/__\s+([^\n_]+?)\s+__/g, "__$1__");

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
