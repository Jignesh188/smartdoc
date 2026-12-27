"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  MessageSquare,
  RefreshCw,
  Trash2,
} from "lucide-react";
import StatusMark from "@/components/rb/StatusMark";
import { authFetch, getApiUrl } from "@/lib/auth";
import type { SourceItem } from "@/types";
import { formatFileSize } from "./SourceStatus";

interface LinkPageDetail {
  source_id: string;
  title: string;
  source_url: string;
  domain: string;
  description: string;
  markdown: string;
  extracted_links: string[];
  extracted_images: string[];
  chunk_count: number;
  table_chunk_count: number;
  link_count: number;
  image_count: number;
  created_at: string;
}

interface Props {
  sources: SourceItem[];
  deletingId: string | null;
  onRefresh: () => void;
  onAsk: (text: string, sourceId?: string) => void;
  onDelete: (source: SourceItem) => void;
  onCopy: (value: string, key: string) => void;
  copied: string;
}

function getHostname(url?: string | null): string {
  if (!url) return "";
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function LinksLibrary({
  sources,
  deletingId,
  onRefresh,
  onAsk,
  onDelete,
  onCopy,
  copied,
}: Props) {
  const linkSources = useMemo(
    () =>
      sources
        .filter((s) => s.source_type === "url")
        .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)),
    [sources],
  );

  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LinkPageDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"formatted" | "raw" | "links">("formatted");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return linkSources;
    return linkSources.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.source_url || "").toLowerCase().includes(q),
    );
  }, [linkSources, query]);

  const openPage = useCallback(async (sourceId: string) => {
    setActiveId(sourceId);
    setDetail(null);
    setError("");
    setMode("formatted");
    setLoading(true);
    try {
      const res = await authFetch(
        `${getApiUrl()}/api/v1/sources/${encodeURIComponent(sourceId)}/markdown`,
        { signal: AbortSignal.timeout(20000) },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(typeof body?.detail === "string" ? body.detail : "Could not load scraped page.");
      }
      const data: LinkPageDetail = await res.json();
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load scraped page.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeId && !linkSources.some((s) => s.id === activeId)) {
      setActiveId(null);
      setDetail(null);
      setError("");
    }
  }, [activeId, linkSources]);

  if (activeId) {
    const sourceMeta = linkSources.find((s) => s.id === activeId);
    return (
      <section className="library linksReaderWrap">
        <div className="linkReaderHeader">
          <button
            type="button"
            className="outlined inlineAction"
            onClick={() => {
              setActiveId(null);
              setDetail(null);
              setError("");
            }}
          >
            <ArrowLeft size={16} />
            Back to Links Data
          </button>

          {detail && (
            <div className="linkReaderActions">
              <button
                type="button"
                className="outlined"
                onClick={() => onCopy(detail.markdown, `md_${detail.source_id}`)}
              >
                {copied === `md_${detail.source_id}` ? <Check size={15} /> : <Copy size={15} />}
                {copied === `md_${detail.source_id}` ? "Copied" : "Copy Markdown"}
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => onAsk(`About ${detail.source_url}, `, detail.source_id)}
              >
                <MessageSquare size={15} />
                Ask AI
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="card evidenceEmpty">
            <StatusMark status="running" size={18} color="#F43E01" label="Loading scraped page…" strike={false} />
          </div>
        ) : error ? (
          <div className="card alert" role="alert">
            {error}
          </div>
        ) : detail ? (
          <div className="card linkReaderCard">
            <div className="linkReaderMeta">
              <span className="tag linkDomainTag">
                <Globe size={13} />
                {detail.domain || getHostname(detail.source_url)}
              </span>
              <h1>{detail.title}</h1>
              {detail.description && <p className="linkReaderDesc">{detail.description}</p>}
              {detail.source_url && /^https?:\/\//i.test(detail.source_url) && (
                <a
                  className="linkReaderUrl"
                  href={detail.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {detail.source_url}
                  <ExternalLink size={13} />
                </a>
              )}
              <div className="linkStatsRow">
                <span className="tag">{detail.chunk_count} chunks</span>
                <span className="tag">{detail.table_chunk_count} tables</span>
                <span className="tag">{detail.link_count} links</span>
                <span className="tag">{detail.image_count} images</span>
                {sourceMeta && (
                  <span className="tag">{new Date(sourceMeta.created_at).toLocaleDateString()}</span>
                )}
              </div>
            </div>

            <div className="linkReaderTabs" role="tablist" aria-label="View format">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "formatted"}
                className={mode === "formatted" ? "chosen" : ""}
                onClick={() => setMode("formatted")}
              >
                <FileText size={15} />
                Formatted Page
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "raw"}
                className={mode === "raw" ? "chosen" : ""}
                onClick={() => setMode("raw")}
              >
                <Code2 size={15} />
                Raw Markdown
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "links"}
                className={mode === "links" ? "chosen" : ""}
                onClick={() => setMode("links")}
              >
                <Link2 size={15} />
                Extracted Links ({detail.extracted_links.length})
              </button>
            </div>

            {mode === "formatted" && (
              <article className="reading aiText linkMarkdown">
                <ReactMarkdown
                  skipHtml
                  remarkPlugins={[remarkGfm]}
                  components={{
                    a: ({ href, children }) =>
                      href && /^https?:\/\//i.test(href) ? (
                        <a href={href} target="_blank" rel="noopener noreferrer">
                          {children}
                        </a>
                      ) : (
                        <span>{children}</span>
                      ),
                    img: ({ src, alt }) =>
                      typeof src === "string" && /^https?:\/\//i.test(src) ? (
                        <img src={src} alt={alt || "Webpage image"} loading="lazy" decoding="async" />
                      ) : null,
                  }}
                >
                  {detail.markdown}
                </ReactMarkdown>
              </article>
            )}

            {mode === "raw" && (
              <pre className="linkRawMarkdown">{detail.markdown}</pre>
            )}

            {mode === "links" && (
              <div className="linkExtractedList">
                {!detail.extracted_links.length ? (
                  <p>No external links were recorded for this page.</p>
                ) : (
                  detail.extracted_links
                    .filter((u) => /^https?:\/\//i.test(u))
                    .map((url) => (
                      <a
                        key={url}
                        className="linkExtractedItem"
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span>{url}</span>
                        <ExternalLink size={13} />
                      </a>
                    ))
                )}
              </div>
            )}
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className="library">
      <div className="libraryHero">
        <div className="libraryHero__copy">
          <h1>Links Data</h1>
          <p>Browse and read full scraped webpages saved from your chat conversations.</p>
        </div>
      </div>

      <div className="row filters">
        <input
          className="linksSearch"
          aria-label="Search scraped links"
          placeholder="Search by page title or URL…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" className="outlined" onClick={onRefresh}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>

      {!filtered.length ? (
        <div className="card center linksEmpty">
          <Globe size={28} />
          <h3>No scraped links yet</h3>
          <p>Paste any webpage link in chat to scrape, organize, and inspect it here.</p>
        </div>
      ) : (
        <div className="linksGrid">
          {filtered.map((s) => (
            <div className="card linkCard" key={s.id}>
              <div className="linkCardTop">
                <span className="tag linkDomainTag">
                  <Globe size={13} />
                  {getHostname(s.source_url)}
                </span>
                <small>{new Date(s.created_at).toLocaleDateString()}</small>
              </div>
              <h3 className="linkCardTitle">{s.title}</h3>
              {s.source_url && /^https?:\/\//i.test(s.source_url) && (
                <a
                  className="linkCardUrl"
                  href={s.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {s.source_url}
                </a>
              )}
              <div className="linkStatsRow">
                <span className="tag">{s.chunk_count} chunks</span>
                <span className="tag">{formatFileSize(s)}</span>
              </div>
              <div className="linkCardActions">
                <button type="button" className="primary" onClick={() => void openPage(s.id)}>
                  <FileText size={15} />
                  View Page
                </button>
                <button
                  type="button"
                  className="outlined"
                  onClick={() => onAsk(`About ${s.source_url || s.title}, `, s.id)}
                >
                  Ask
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${s.title}`}
                  disabled={!!deletingId}
                  onClick={() => onDelete(s)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
