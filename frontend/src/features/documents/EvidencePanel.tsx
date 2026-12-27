"use client";

import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, X } from "lucide-react";
import JellyRadio from "@/components/rb/JellyRadio";
import StatusMark from "@/components/rb/StatusMark";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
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
  const filtered = pageEvidence.filter(
    (item) => tab === "All" || tab.toLowerCase().startsWith(item.kind),
  );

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
          chipColor="#ECECE5"
          activeColor="#302B28"
          textColor="#302B28"
          activeTextColor="#FAFAF8"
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
          <blockquote>
            {chunk.kind === "image" ? (
              <AiText text={chunk.full_content || chunk.content_preview} />
            ) : (
              chunk.full_content || chunk.content_preview
            )}
          </blockquote>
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
                      components={{ img: () => null }}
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
          {!loadingPageEvidence && !filtered.length && (
            <p>No additional evidence available.</p>
          )}
        </>
      )}
    </aside>
  );
}
