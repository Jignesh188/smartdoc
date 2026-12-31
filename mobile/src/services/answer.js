// Mobile copy of the web Markdown rules and thinking labels. Inline taps are handled by Reading.
// Preserve code verbatim, including things that look like citations or emphasis.
export function normalizeAiMarkdown(
  raw,
  citations = new Map(),
  streaming = false,
  cited,
) {
  const code =
    /(^ *```[^\n]*\n[\s\S]*?(?:^ *```[ \t]*$|(?![\s\S]))|^ *~~~[^\n]*\n[\s\S]*?(?:^ *~~~[ \t]*$|(?![\s\S]))|`+[^`\n]+`+)/gm;
  return raw
    .split(code)
    .map((part, i, parts) => {
      if (i % 2) return part;
      let text = normalizeProse(part, citations, cited)
        .replace(/\$([a-zA-Z0-9 ]*)\\times\s*([a-zA-Z0-9 ]*)\$/g, "$1×$2")
        .replace(/(^|\n)[ \t]*--[ \t]+(?=\S)/g, "$1- ")
        // Vision captions often flatten an entire list into one paragraph.
        .replace(/(\*\*|[.:;!?])[\t ]+(?:\*|--?)[\t ]+(?=\*\*|["“])/g, "$1\n- ")
        .replace(/(\*\*[^*\n]+\*\*)[ \t]+\*[ \t]+(?=\S)/g, "$1\n- ");
      if (streaming && i === parts.length - 1) {
        // Close incomplete emphasis for display only. Never mutate stored text.
        text = text
          .replace(/((?:^|[\s(])\*\*[^\s*][^*\n]*)\*$/, "$1**")
          .replace(/((?:^|[\s(])__[^\s_][^_\n]*)_$/, "$1__");
        const line = text.slice(text.lastIndexOf("\n") + 1);
        const open = line.match(/(?:^|[\s(])(\*\*|__|\*|_)([^\s*_][^*_\n]*)$/);
        if (open) text = text.trimEnd() + open[1];
        else if (/(?:^|\s)(?:\*{1,2}|_{1,2})$/.test(line))
          text = text.replace(/[*_]+$/, "");
      }
      return text;
    })
    .join("");
}
function normalizeProse(raw, citations, cited) {
  if (!raw) return "";
  let text = raw
    // Normalize full-width citation brackets like 【1】 or 【1, 3】
    .replace(/【(\d+(?:\s*,\s*\d+)*)】/g, (_, nums) =>
      nums
        .split(",")
        .map((n) => `[${n.trim()}]`)
        .join(" "),
    )
    // Expand comma-separated numeric citations like [1, 2] -> [1] [2]
    .replace(/\[(\d+(?:\s*,\s*\d+)+)\]/g, (_, nums) =>
      nums
        .split(",")
        .map((n) => `[${n.trim()}]`)
        .join(" "),
    )
    // Unescape accidental markdown escapes
    .replace(/\\([*_#])/g, "$1")
    // Restrict fixes to opening delimiters so "bold and bold" keeps its spaces.
    .replace(
      /(^|[\s(])\*\*[ \t]+([^\n*]+?)[ \t]+\*\*(?=$|[\s.,:;!?)])/g,
      "$1**$2**",
    )
    .replace(
      /(^|[\s(])__[ \t]+([^\n_]+?)[ \t]+__(?=$|[\s.,:;!?)])/g,
      "$1__$2__",
    );
  if (citations.size > 0) {
    for (const [, numStr] of text.matchAll(/\[(\d+)\](?!\()/g)) {
      const n = Number(numStr);
      if (citations.has(n)) cited?.add(n);
    }
  }
  return text;
}
export function passagePreview(chunk) {
  const text = chunk.content_preview
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/^\s*(?:#{1,6}|>|[-*+])\s+/gm, "")
    .replace(/(\*\*|__|~~|\x60+|\|)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text || /[\p{Cc}\p{Co}\uFFFD\u25A1\u2612]/u.test(text)) {
    return chunk.kind === "table"
      ? "View table"
      : chunk.kind === "image"
        ? "View figure"
        : "View original passage";
  }
  return text;
}
export const THINKING_STATES = [
  "Analyzing your question...",
  "Searching through documents...",
  "Processing information...",
  "Formulating response...",
  "Reviewing sources...",
];
export const LINK_THINKING_STATES = [
  "Validating link",
  "Scraping webpage structure",
  "Organizing Markdown sections",
  "Generating embeddings",
  "Saving to vector store",
  "Preparing grounded answer",
];
const CHAT_URL_RE = /https?:\/\/[^\s<>"']+/i;
export function extractFirstUrl(text) {
  const match = text.match(CHAT_URL_RE);
  if (!match) return null;
  let url = match[0];
  while (url && ".,;:!?)]}>\"'".includes(url[url.length - 1])) {
    if (
      url.endsWith(")") &&
      (url.match(/\(/g)?.length ?? 0) >= (url.match(/\)/g)?.length ?? 0)
    )
      break;
    url = url.slice(0, -1);
  }
  return url || null;
}

export function prepareAnswer(item) {
  const chunks = new Map(
    (item.retrieved_chunks || []).map((x) => [x.parent_id, x]),
  );
  const refs = item.citations?.length
    ? item.citations.map((x) => ({ ...chunks.get(x.parent_id), ...x }))
    : Array.from(chunks.values(), (x, i) => ({
        ...x,
        index: i + 1,
        title: x.source_title,
        snippet: x.content_preview,
      }));
  const cited = new Set(),
    groups = new Map();
  const text = normalizeAiMarkdown(
    item.content,
    new Map(refs.map((x) => [x.index, x])),
    false,
    cited,
  );
  for (const ref of refs) {
    if (cited.size && !cited.has(ref.index)) continue;
    if (!groups.has(ref.source_id)) groups.set(ref.source_id, []);
    groups.get(ref.source_id).push(ref);
  }
  return { text, refs, cited: cited.size > 0, groups: [...groups.values()] };
}
export function thinkingStage(url, elapsed) {
  const link = !!url && elapsed < 10000;
  const index = link
    ? Math.floor(elapsed / 2500)
    : Math.floor((elapsed - (url ? 10000 : 0)) / 2000) % THINKING_STATES.length;
  const steps = (link ? LINK_THINKING_STATES : THINKING_STATES).slice(
    0,
    index + 1,
  );
  return { link, steps, label: steps[steps.length - 1] };
}
