"use client";

import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, X } from "lucide-react";
import JellyRadio from "@/components/rb/JellyRadio";
import StatusMark from "@/components/rb/StatusMark";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { ScrollableTable } from "@/features/chat/ScrollableTable";
import { AiText } from "@/features/chat/AiText";
import type { PageEvidenceItem, RetrievedChunk } from "@/types";

interface EvidencePanelProps {
  chunk: RetrievedChunk;
  citationIndex?: number;
  tab: string;
  setTab: (value: string) => void;
  zoomControls: ReactNode;
  renderPreview: (sourceId: string, pageNumber: number) => ReactNode;
  pageEvidence: PageEvidenceItem[];
  loadingPageEvidence: boolean;
  copied: string;
  onCopy: (value: string, key: string) => void;
  onAsk: (question: string, sourceId?: string) => void;
  onInspect: (sourceId: string, pageNumber: number) => void;
  onClose: () => void;
}

// Missing PDF Unicode mappings can produce control codes, private-use
// characters and replacement glyphs. Do not guess the original wording.
function unreadablePdfText(text: string) {
  const compact = text.replace(/\s/g, "");
  if (!compact) return false;
  const invalid = compact.match(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd\p{Co}]/gu)?.length ?? 0;
  if (invalid >= 3 || invalid / compact.length >= 0.04) return true;
  const boxes = compact.match(/[\u2612\u22a0]/gu)?.length ?? 0;
  if (boxes && (boxes >= 3 || boxes / compact.length >= 0.05)) return true;
  // Legacy fonts may instead yield mixed-case runs with stray symbols.
  const words = text.split(/\s+/).filter((word) => word.length >= 6);
  const noisy = words.filter((word) =>
    /[a-z]/.test(word) && /[A-Z]/.test(word) &&
    /[a-z][A-Z]|[A-Z][a-z][A-Z]/.test(word) &&
    /[\\^\x60\u2612\u22a0]|[A-Za-z][^a-zA-Z0-9\s.,:/'"-][A-Za-z]/.test(word)
  );
  return noisy.length >= 2 && noisy.length >= words.length / 2;
}

/** Side panel displaying the cited excerpt, extracted links, and full page evidence. */
export function EvidencePanel({
  chunk,
  citationIndex,
  tab,
  setTab,
  zoomControls,
  renderPreview,
  pageEvidence,
  loadingPageEvidence,
  copied,
  onCopy,
  onAsk,
  onInspect,
  onClose,
}: EvidencePanelProps) {
  const excerpt = chunk.full_content || chunk.content_preview || "";
  const pdf = !chunk.source_url && !!chunk.page_number;
  const unreadable = pdf && chunk.kind !== "image" && unreadablePdfText(excerpt);
  const context = pageEvidence.filter((item) =>
    item.source_id === chunk.source_id && item.page_number === chunk.page_number &&
    (tab === "All" || tab.toLowerCase().startsWith(item.kind))
  );
  const filtered = context.filter((item) =>
    !pdf || item.kind === "image" || !unreadablePdfText(item.raw_content)
  );
  const showNotice = unreadable || context.length !== filtered.length;

  return (
    <aside className="evidence">
      <header className="row">
        <strong>{chunk.source_title}</strong>
        <button aria-label="Close evidence" onClick={onClose}>
          <X />
        </button>
      </header>
      <small>
        Citation [{citationIndex}] · {chunk.source_url ? "Linked source" : `Page ${chunk.page_number}`} ·{" "}
        {chunk.score > 0
          ? `${(chunk.score * 100).toFixed(1)}% similarity`
          : "Keyword match"}
      </small>
      <div className="filters">
        <JellyRadio
          ariaLabel="Filter evidence"
          items={["All", "Text", "Tables", "Images", "Preview"]}
          value={tab}
          onChange={setTab}
          size="sm"
          chipColor="var(--sub)"
          activeColor="var(--chip-active)"
          textColor="var(--ink)"
          activeTextColor="var(--chip-active-text)"
          swell={0.1}
          barge={2}
          gap={6}
        />
      </div>
      {chunk.source_url && /^https?:\/\//i.test(chunk.source_url) && (
        <a
          className="block"
          href={chunk.source_url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {chunk.source_url}
        </a>
      )}
      {tab === "Preview" ? (
        chunk.source_url && /^https?:\/\//i.test(chunk.source_url) ? (
          <div className="card">
            <p>Open the original link to view this source.</p>
            <a
              className="block"
              href={chunk.source_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open original source
            </a>
          </div>
        ) : (
          <>
            {zoomControls}
            {renderPreview(chunk.source_id, chunk.page_number || 1)}
            <button onClick={() => onInspect(chunk.source_id, chunk.page_number || 1)}>
              Open full viewer
            </button>
          </>
        )
      ) : (
        <>
          {showNotice && (
            <div className="card" role="status">
              <p>Some text on this page could not be decoded reliably. Check the original PDF for the exact wording.</p>
              <button className="outlined" onClick={() => setTab("Preview")}>
                View original page
              </button>
            </div>
          )}
          {!unreadable && pdf && chunk.kind === "table" ? (
            <div className="reading">
              <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]}
                components={{ table: ScrollableTable, img: () => null, a: ({ children }) => <>{children}</> }}>
                {excerpt}
              </ReactMarkdown>
            </div>
          ) : !unreadable && (
            <blockquote>
              {chunk.kind === "image" ? <AiText text={excerpt} /> : excerpt}
            </blockquote>
          )}
          {chunk.extracted_links
            ?.filter((url) => /^https?:\/\//i.test(url))
            .map((url) => (
              <a
                className="block"
                href={url}
                key={url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {url}
              </a>
            ))}
          <h3>Page context</h3>
          {loadingPageEvidence ? (
            <div className="evidenceEmpty">
              <StatusMark
                status="running"
                size={16}
                color="#F43E01"
                label="Loading page evidence…"
                strike={false}
              />
            </div>
          ) : (
            filtered.map((item) => (
              <div className="reading card" key={item.parent_id}>
                {item.image_url && (
                  <AuthenticatedImage src={item.image_url} alt="Page figure" />
                )}
                {item.kind === "table" ? (
                  <>
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{ img: () => null, table: ScrollableTable }}
                    >
                      {item.raw_content}
                    </ReactMarkdown>
                    <button onClick={() => onCopy(item.raw_content, item.parent_id)}>
                      <Copy />
                      {copied === item.parent_id ? "Copied" : "Copy table"}
                    </button>
                    <button
                      onClick={() =>
                        onAsk(
                          chunk.source_url ? `Explain the table in ${item.source_title}` :
                            `Explain the table on page ${item.page_number} of ${item.source_title}`, chunk.source_id,
                        )
                      }
                    >
                      Ask about table
                    </button>
                  </>
                ) : item.kind === "image" ? (
                  <AiText text={item.raw_content} />
                ) : (
                  item.raw_content
                )}
              </div>
            ))
          )}
          {!loadingPageEvidence && !showNotice && !filtered.length && (
            <p>No additional evidence available.</p>
          )}
        </>
      )}
    </aside>
  );
}
