"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Brand, studio } from "../Brand";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Image as ImageIcon,
  MessageSquare,
  ArrowUp,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  FolderOpen,
  Layers,
  Menu,
  Paperclip,
  Search,
  Settings,
  SquarePen,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useDeletion } from "@/features/workspace/useDeletion";
import { WorkspaceSettings } from "@/features/workspace/WorkspaceSettings";
import { DocumentLibrary } from "@/features/documents/DocumentLibrary";
import { ImageGallery } from "@/features/documents/ImageGallery";
import { SourceStatus, formatFileSize } from "@/features/documents/SourceStatus";
import { Dialog } from "@/components/Dialog";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { useWorkspaceSession } from "@/features/session/useWorkspaceSession";
import { useChat } from "@/features/chat/useChat";
import { groupSessionsByDate, normalizeAiMarkdown } from "@/features/chat/format";
import { usePdfUpload } from "@/features/documents/usePdfUpload";
import { useSources } from "@/features/documents/useSources";
import { UploadCard } from "@/features/documents/UploadCard";
import { useEvidence } from "@/features/documents/useEvidence";
import type { GalleryImageItem } from "@/types";

export default function WorkspacePage() {
  const [search, setSearch] = useState<string | null>(null);
  const [detail, setDetail] = useState(""),
    [page, setPage] = useState(1);
  const [tab, setTab] = useState("All"),
    [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState("");
  const [shortcutLabel, setShortcutLabel] = useState("Ctrl+K");
  useEffect(() => {
    if (typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform)) {
      setShortcutLabel("⌘K");
    }
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch("");
      }
      if (e.key === "Escape") {
        setIsSidebarOpen(false);
        setEvidenceViewer(null);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  // Sidebar view & Extracted Images Gallery
  const [activeView, setActiveView] = useState<
    "chat" | "images" | "documents" | "settings"
  >("chat");
  const [lightboxImage, setLightboxImage] = useState<{
    item: GalleryImageItem;
    indexInDoc: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => activeRequest.current?.abort(), []);

  const { user, workspace, authChecking, authError, handleLogout } = useWorkspaceSession(activeRequest);
  const showChat = useCallback(() => {
    setActiveView("chat");
    setIsSidebarOpen(false);
  }, []);
  const {
    sessionListFailed, fetchSessions, chatSessions, turns, sessionId, loadSession, handleNewChat, handleAsk, question, setQuestion,
    topK, setTopK, asking, historyFailed, loadingMessages, thinkingLabel, removeSession,
    removeEvidence, getRevision,
  } = useChat(workspace, activeRequest, showChat);
  const { sources, refreshFailed, fetchSources, updateSource, removeSource } = useSources(workspace);
  const {
    receipt, sending, uploadError, setUploadError, handleFileUpload,
    forgetUpload, dismissUpload,
  } = usePdfUpload(workspace, showChat, updateSource);

  const { evidenceViewer, setEvidenceViewer, pageEvidence, loadingPageEvidence,
    galleryGroups, setGalleryGroups, loadingGallery, fetchGallery, openEvidenceViewer,
  } = useEvidence(workspace, setTab, setZoom, setUploadError);

  const openImagesView = useCallback(() => {
    setActiveView("images");
    setIsSidebarOpen(false);
    fetchGallery();
  }, [fetchGallery]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  }, [question]);

  useEffect(() => {
    if (turns.at(-1)?.streaming) {
      chatEndRef.current?.scrollIntoView({ behavior: "instant", block: "end" });
    } else if (turns.length > 0 && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [turns]);

  const { pendingDelete, setPendingDelete, deleteError, deletingId, dismissDelete, confirmDelete } =
    useDeletion(getRevision, removeSession, (id) => {
      forgetUpload(id);
      removeSource(id);
      removeEvidence(id);
      setGalleryGroups((groups) => groups.filter((group) => group.source_id !== id));
      if (detail === id) setDetail("");
      if (evidenceViewer?.chunk.source_id === id) setEvidenceViewer(null);
    });

  if (authChecking)
    return (
      <main className={studio + " waiting"}>
        {authError ? (
          <div className="card">
            Unable to load your workspace.{" "}
            <button onClick={() => location.reload()}>Retry</button>
          </div>
        ) : (
          "Loading workspace…"
        )}
      </main>
    );
  const selected = sources.find((s) => s.id === detail);
  const ev = evidenceViewer?.chunk;
  const matches = chatSessions.filter((s) =>
    s.title.toLowerCase().includes(search?.trim().toLowerCase() || ""),
  );
  function navigate(view: typeof activeView) {
    setIsSidebarOpen(false);
    setEvidenceViewer(null);
    if (view === "images") {
      openImagesView();
    } else setActiveView(view);
  }
  function ask(text: string) {
    setDetail("");
    setLightboxImage(null);
    navigate("chat");
    setQuestion(text);
    requestAnimationFrame(() => textareaRef.current?.focus());
  }
  function inspect(id: string, n = 1) {
    setPage(n);
    setDetail(id);
    setZoom(1);
    setLightboxImage(null);
    setEvidenceViewer(null);
  }
  const uploadBusy = !!sending;
  function upload() {
    if (!uploadBusy) fileInputRef.current?.click();
  }
  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      setUploadError("Clipboard unavailable. Select the text to copy it.");
    }
  }
  const initials = user?.full_name
    .split(" ")
    .map((x) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const nav = (
    <>
      {(
        [
          ["chat", "Chats", MessageSquare],
          ["documents", "My Documents", FolderOpen],
          ["images", "Images", ImageIcon],
        ] as const
      ).map(([key, title, Icon]) => (
        <button
          key={key}
          className={activeView === key ? "chosen" : ""}
          onClick={() => navigate(key)}
        >
          <Icon />
          {title}
        </button>
      ))}
    </>
  );
  const uploadButton = (
    <button className="primary" disabled={uploadBusy} onClick={upload}>
      <Upload />
      Upload PDF
    </button>
  );
  const usage = (
    <p className="meta">
      One PDF up to 4.5 MB · Auto-delete after 7 days
    </p>
  );
  const transfers = (
    <UploadCard receipt={receipt ? sources.find(source => source.id === receipt.id) ?? receipt : null} sending={sending} onDismiss={dismissUpload} />
  );
  const preview = (id: string, n: number) => (
    <div className="preview">
      <div style={{ width: zoom * 100 + "%" }}>
        <AuthenticatedImage
          src={"/api/v1/sources/" + id + "/pages/" + n + "/preview"}
          alt={"Page " + n}
        />
      </div>
    </div>
  );
  const zoomControls = (
    <div className="inline">
      <button
        aria-label="Zoom out"
        onClick={() => setZoom(Math.max(0.5, zoom - 0.25))}
      >
        <ZoomOut />
      </button>
      {zoom * 100}%
      <button
        aria-label="Zoom in"
        onClick={() => setZoom(Math.min(3, zoom + 0.25))}
      >
        <ZoomIn />
      </button>
    </div>
  );
  const composer = (
    <div className="composerArea">
      <form onSubmit={handleAsk} className="composer">
        <textarea
          ref={textareaRef}
          rows={2}
          maxLength={4000}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void handleAsk();
            }
          }}
          aria-label="Ask a question"
          placeholder="Ask anything about your documents…"
        />
        <div className="row">
          <button type="button" disabled={uploadBusy} onClick={upload}>
            <Paperclip />
            Attach PDF
          </button>
          <button type="button" onClick={() => navigate("documents")}>
            <Layers />
            {sources.length} {sources.length === 1 ? "source" : "sources"}
          </button>
          <button
            className="primary send"
            disabled={!question.trim() || asking || loadingMessages || historyFailed}
            aria-label="Send question"
          >
            <ArrowUp />
          </button>
        </div>
      </form>
      {usage}
    </div>
  );
  return (
    <div
      className={studio + " shell"}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        handleFileUpload(e.dataTransfer.files);
      }}
    >
      <input
        hidden
        ref={fileInputRef}
        disabled={uploadBusy}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          handleFileUpload(e.target.files);
          e.target.value = "";
        }}
      />
      {isSidebarOpen && (
        <button
          className="shade"
          aria-label="Close navigation"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
      <aside className={"rail " + (isSidebarOpen ? "open" : "")}>
        <Brand />
        <button className="outlined" onClick={handleNewChat}>
          <SquarePen />
          New chat
        </button>
        <button onClick={() => setSearch("")}>
          <Search />
          Search conversations <kbd>{shortcutLabel}</kbd>
        </button>
        <nav>{nav}</nav>
        <div className="history">
          {sessionListFailed && (
            <button onClick={fetchSessions}>Retry loading chats</button>
          )}
          {groupSessionsByDate(chatSessions).map((g) => (
            <section key={g.label}>
              <small>{g.label}</small>
              {g.items.map((s) => (
                <div
                  key={s.id}
                  className={"row " + (sessionId === s.id ? "selected" : "")}
                >
                  <button onClick={() => loadSession(s)}>
                    <span>{s.title}</span>
                  </button>
                  <button
                    aria-label="Delete conversation"
                    onClick={() => setPendingDelete({ id: s.id, title: s.title, kind: "conversation" })}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </section>
          ))}
        </div>
        <button className="profile" onClick={() => navigate("settings")}>
          <i>{initials}</i>
          <span>
            {user?.full_name}
            <small>{workspace?.name}</small>
          </span>
          <Settings />
        </button>
      </aside>
      <main className="stage">
        <header className="row top">
          <button
            className="mobile"
            aria-label="Open navigation"
            onClick={() => setIsSidebarOpen(true)}
          >
            <Menu />
          </button>
          <strong>
            {activeView === "chat"
              ? chatSessions.find((s) => s.id === sessionId)?.title ||
                workspace?.name
              : activeView === "images"
                ? "Extracted Images"
                : activeView === "documents"
                  ? "My Documents"
                  : "Profile & Settings"}
          </strong>
          {activeView === "chat" ? (
            <button onClick={() => navigate("documents")}>
              <BookOpen />
              View sources
            </button>
          ) : (
            uploadButton
          )}
        </header>
        {(uploadError || refreshFailed) && (
          <div className="alert row" role="alert">
            {uploadError || "Could not refresh documents."}
            <button
              onClick={() => {
                setUploadError(null);
                if (!uploadError) void fetchSources();
              }}
            >
              {uploadError ? "Dismiss" : "Retry"}
            </button>
          </div>
        )}
        {activeView === "chat" && (
          <>
            <section className={"thread " + (!turns.length ? "empty" : "")}>
              <div className="column">
                {loadingMessages ? (
                  <p>Loading conversation…</p>
                ) : historyFailed ? (
                  <p role="alert">Could not load this conversation. Select it again to retry.</p>
                ) : !turns.length ? (
                  <div className="welcome">
                    <Layers className="mark" />
                    <h1>What would you like to explore?</h1>
                    <p>
                      Upload a document or ask a question about your knowledge
                      base.
                    </p>
                    <div className="chips">
                      {sources.slice(0, 3).map((s) => (
                        <button
                          className="outlined"
                          key={s.id}
                          onClick={() => inspect(s.id)}
                        >
                          <FileText />
                          <span>{s.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  turns.map((t) => {
                    // Removing a PDF leaves gaps in the original citation numbers.
                    const numbers = new Map(t.citations?.map((c) => [c.parent_id, c.index]));
                    const chunks = new Map(
                      (t.retrieved_chunks || []).map((c, i) => [numbers.get(c.parent_id) ?? i + 1, c]),
                    );
                    return t.role === "user" ? (
                      <div className="bubble" key={t.id}>
                        {t.content}
                      </div>
                    ) : (
                      <article key={t.id}>
                        <strong className="inline">
                          <Layers className="mark" />
                          SmartDoc
                        </strong>
                        {t.streaming ? (
                          <div className="streamText" aria-busy="true">{t.content}</div>
                        ) : t.isLoading ? (
                          <p role="status">{thinkingLabel}</p>
                        ) : (
                          <>
                            <div className="reading">
                              <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                components={{
                                  a: ({ href, children }) => {
                                    const n = Number(
                                      href?.match(/^#cite-(\d+)$/)?.[1],
                                    );
                                    const chunk = chunks.get(n);
                                    return chunk ? (
                                      <button
                                        className="cite"
                                        onClick={() =>
                                          openEvidenceViewer(chunk, n)
                                        }
                                      >
                                        {n}
                                      </button>
                                    ) : (
                                      <a
                                        href={href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                      >
                                        {children}
                                      </a>
                                    );
                                  },
                                  img: () => null,
                                }}
                              >
                                {normalizeAiMarkdown(t.content, chunks)}
                              </ReactMarkdown>
                            </div>
                            {Array.from(chunks, ([n, c]) =>
                              c.kind === "image" && c.image_url ? (
                                <button className="answerFigure" key={c.parent_id}
                                  onClick={() => openEvidenceViewer(c, n)}>
                                  <AuthenticatedImage src={c.image_url} alt={c.content_preview || c.source_title} />
                                  <span>[{n}] {c.source_title} · Page {c.page_number}</span>
                                </button>
                              ) : null,
                            )}
                            <div className="chips">
                              {Array.from(chunks, ([n, c]) => (
                                <button
                                  className="outlined"
                                  key={c.parent_id}
                                  title={c.source_title}
                                  onClick={() => openEvidenceViewer(c, n)}
                                >
                                  <b>{n}</b>
                                  <span>{c.source_title}</span> p.
                                  {c.page_number}
                                </button>
                              ))}
                            </div>
                            <button onClick={() => copy(t.content, t.id)}>
                              {copied === t.id ? <Check /> : <Copy />}
                              {copied === t.id ? "Copied" : "Copy"}
                            </button>
                          </>
                        )}
                      </article>
                    );
                  })
                )}
                {transfers}
                <div ref={chatEndRef} />
                {!turns.length && (
                  <>
                    {composer}
                    <div className="chips prompts">
                      {[
                        "Summarize this document",
                        "Extract key findings",
                        "Explain a table",
                      ].map((x) => (
                        <button
                          className="outlined"
                          key={x}
                          onClick={() => ask(x)}
                        >
                          {x}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </section>
            {turns.length > 0 && composer}
          </>
        )}

        {activeView === "documents" && (
          <DocumentLibrary sources={sources} usage={usage} uploadButton={uploadButton}
            ask={ask} inspect={inspect} deletingId={deletingId}
            onDelete={({id, title}) => setPendingDelete({ id, title, kind: "document" })} />
        )}
        {activeView === "images" && (
          <ImageGallery galleryGroups={galleryGroups} loadingGallery={loadingGallery}
            fetchGallery={fetchGallery} ask={ask} onOpen={(item, indexInDoc) => {
              setZoom(1);
              setLightboxImage({ item, indexInDoc });
            }} />
        )}
        {activeView === "settings" && (
          <WorkspaceSettings user={user} workspace={workspace} topK={topK}
            setTopK={setTopK} handleLogout={handleLogout} usage={usage} />
        )}
        <nav className="mobile tabs">{nav}</nav>
      </main>
      {ev && (
        <aside className="evidence">
          <header className="row">
            <strong>{ev.source_title}</strong>
            <button
              aria-label="Close evidence"
              onClick={() => setEvidenceViewer(null)}
            >
              <X />
            </button>
          </header>
          <small>
            Citation [{evidenceViewer?.citationIndex}] · Page {ev.page_number} ·{" "}
            {ev.score > 0 ? `${(ev.score * 100).toFixed(1)}% similarity` : "Keyword match"}
          </small>
          <div className="chips filters">
            {["All", "Text", "Tables", "Images", "Preview"].map((x) => (
              <button
                key={x}
                className={tab === x ? "chosen" : ""}
                onClick={() => setTab(x)}
              >
                {x}
              </button>
            ))}
          </div>
          {tab === "Preview" ? (
            <>
              {zoomControls}
              {preview(ev.source_id, ev.page_number || 1)}
              <button
                onClick={() => inspect(ev.source_id, ev.page_number || 1)}
              >
                Open full viewer
              </button>
            </>
          ) : (
            <>
              <blockquote>{ev.full_content || ev.content_preview}</blockquote>
              {ev.extracted_links
                ?.filter((x) => /^https?:\/\//i.test(x))
                .map((x) => (
                  <a
                    className="block"
                    href={x}
                    key={x}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {x}
                  </a>
                ))}
              <h3>Page context</h3>
              {loadingPageEvidence ? (
                <p>Loading page…</p>
              ) : (
                pageEvidence
                  .filter(
                    (x) =>
                      tab === "All" || tab.toLowerCase().startsWith(x.kind),
                  )
                  .map((x) => (
                    <div className="reading card" key={x.parent_id}>
                      {x.image_url && (
                        <AuthenticatedImage
                          src={x.image_url}
                          alt="Page figure"
                        />
                      )}
                      {x.kind === "table" ? (
                        <>
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{ img: () => null }}
                          >
                            {x.raw_content}
                          </ReactMarkdown>
                          <button
                            onClick={() => copy(x.raw_content, x.parent_id)}
                          >
                            <Copy />
                            {copied === x.parent_id ? "Copied" : "Copy table"}
                          </button>
                          <button
                            onClick={() =>
                              ask(
                                "Explain the table on page " +
                                  x.page_number +
                                  " of " +
                                  x.source_title,
                              )
                            }
                          >
                            Ask about table
                          </button>
                        </>
                      ) : (
                        x.raw_content
                      )}
                    </div>
                  ))
              )}
              {!loadingPageEvidence &&
                !pageEvidence.some(
                  (x) => tab === "All" || tab.toLowerCase().startsWith(x.kind),
                ) && <p>No additional evidence available.</p>}
            </>
          )}
        </aside>
      )}
      {search !== null && (
        <Dialog label="Search conversations" close={() => setSearch(null)}>
          <input
            autoFocus
            placeholder="Search by conversation title"
            aria-label="Search by title"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches.length) {
                setSearch(null);
                void loadSession(matches[0]);
              }
            }}
          />
          <div className="results">
            {matches.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setSearch(null);
                  void loadSession(s);
                }}
              >
                <MessageSquare />
                {s.title}
              </button>
            ))}
          </div>
          <small>{matches.length} matching conversations</small>
        </Dialog>
      )}
      {selected && (
        <Dialog wide label={selected.title} close={() => setDetail("")}>
          <small>
            {formatFileSize(selected)} · {selected.page_count} pages ·{" "}
            {selected.detected_language.toUpperCase()} · {selected.chunk_count}{" "}
            indexed chunks
          </small>
          <SourceStatus source={selected} />
          {selected.warnings?.map((w) => (
            <p key={w}>{w}</p>
          ))}
          <div className="row controls">
            <button
              className="primary"
              disabled={selected.status !== "indexed"}
              onClick={() => ask("In " + selected.title + ", ")}
            >
              Ask questions
            </button>
            <button
              disabled={!!deletingId}
              onClick={() => setPendingDelete({ id: selected.id, title: selected.title, kind: "document" })}
            >
              <Trash2 />
              Delete document
            </button>
          </div>
          <p>
            {selected.text_chunk_count} text chunks ·{" "}
            {selected.table_chunk_count} table chunks ·{" "}
            {selected.image_chunk_count} image chunks
          </p>
          {selected.delete_at && (
            <small>
              Auto-deletes {new Date(selected.delete_at).toLocaleString()}
            </small>
          )}
          {!!selected.page_count && selected.status === "indexed" && (
            <>
              <div className="row controls">
                <div className="inline">
                  <button
                    disabled={page <= 1}
                    aria-label="Previous page"
                    onClick={() => setPage(page - 1)}
                  >
                    <ChevronLeft />
                  </button>
                  Page {page} of {selected.page_count}
                  <button
                    disabled={page >= selected.page_count}
                    aria-label="Next page"
                    onClick={() => setPage(page + 1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
                {zoomControls}
              </div>
              {preview(selected.id, page)}
            </>
          )}
        </Dialog>
      )}
      {pendingDelete && (
        <Dialog destructive label={`Delete ${pendingDelete.kind}?`} close={dismissDelete}>
          <p className="deleteTitle">{pendingDelete.title}</p>
          <p>
            {pendingDelete.kind === "conversation"
              ? "All messages in this conversation will be permanently deleted. Your documents will stay in the workspace."
              : "This PDF and its searchable evidence will be permanently deleted. Your conversations will stay in the workspace."}
          </p>
          {deleteError && <p className="deleteError" role="alert">{deleteError}</p>}
          <div className="deleteActions">
            <button autoFocus className="outlined" disabled={!!deletingId} onClick={dismissDelete}>Cancel</button>
            <button className="deleteAction" disabled={!!deletingId} onClick={confirmDelete}>
              {deletingId ? "Deleting…" : `Delete ${pendingDelete.kind}`}
            </button>
          </div>
        </Dialog>
      )}
      {lightboxImage && (
        <Dialog
          wide
          label={
            "Figure " +
            (lightboxImage.indexInDoc + 1) +
            " · " +
            lightboxImage.item.source_title
          }
          close={() => setLightboxImage(null)}
        >
          {zoomControls}
          <div className="preview">
            <div style={{ width: zoom * 100 + "%" }}>
              <AuthenticatedImage
                src={lightboxImage.item.image_url}
                alt="Expanded figure"
              />
            </div>
          </div>
          <p>{lightboxImage.item.caption}</p>
          <button
            onClick={() =>
              inspect(
                lightboxImage.item.source_id,
                lightboxImage.item.page_number || 1,
              )
            }
          >
            Open source document
          </button>
          <button
            onClick={() =>
              ask(
                "Explain the figure on page " +
                  lightboxImage.item.page_number +
                  " of " +
                  lightboxImage.item.source_title,
              )
            }
          >
            Ask about image
          </button>
        </Dialog>
      )}
    </div>
  );
}
