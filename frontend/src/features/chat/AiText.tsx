import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { BlurHighlight } from "@/components/rb/BlurHighlight";
import type { RetrievedChunk } from "@/types";
import { ScrollableTable } from "./ScrollableTable";
import { normalizeAiMarkdown } from "./format";

const plugins = [remarkGfm];
const captionComponents: Components = {
  table: ScrollableTable,
  img: () => null,
  a: ({ children }) => <>{children}</>,
  strong: ({ children }) => <BlurHighlight inline>{children}</BlurHighlight>,
};

interface Props {
  text: string;
  streaming?: boolean;
  citations?: ReadonlyMap<number, RetrievedChunk>;
  onCite?: (chunk: RetrievedChunk, index: number) => void;
}

export const AiText = memo(function AiText({ text, streaming = false, citations, onCite }: Props) {
  const link: Components["a"] = ({ href, children }) => {
    const n = Number(href?.match(/^#cite-(\d+)$/)?.[1]);
    const chunk = citations?.get(n);
    return chunk && onCite ? (
      <button className="cite" onClick={() => onCite(chunk, n)}>{n}</button>
    ) : (
      <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
    );
  };
  return (
    <div className={`reading aiText${streaming ? " streamText" : ""}`} aria-busy={streaming}>
      <ReactMarkdown skipHtml remarkPlugins={plugins}
        components={onCite ? { ...captionComponents, a: link } : captionComponents}>
        {normalizeAiMarkdown(text, citations, streaming)}
      </ReactMarkdown>
    </div>
  );
}, (prev, next) => {
  // Avoid parsing every historical answer again for each live update.
  if (prev.text !== next.text || prev.streaming !== next.streaming ||
      prev.onCite !== next.onCite || prev.citations?.size !== next.citations?.size) return false;
  if (prev.citations) {
    for (const [n, chunk] of prev.citations) if (next.citations?.get(n) !== chunk) return false;
  }
  return true;
});
