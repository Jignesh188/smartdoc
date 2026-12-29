"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { BrandMark, studio } from "../Brand";
import {
  Image as ImageIcon,
  MessageSquare,
  BookOpen,
  Check,
  Copy,
  FileText,
  FolderOpen,
  Globe,
  Layers,
  Menu,
  Pencil,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Attachment01Icon, File02Icon } from "@hugeicons/core-free-icons";
import PromptBar from "@/components/rb/PromptBar";
import ThoughtLine from "@/components/rb/ThoughtLine";
import LatticeLoader from "@/components/rb/LatticeLoader";
import StatusMark from "@/components/rb/StatusMark";
import HoldButton from "@/components/rb/HoldButton";
import { AppSidebar } from "@/components/rb/AppSidebar";
import { useDeletion } from "@/features/workspace/useDeletion";
import { Dialog } from "@/components/Dialog";
import { ToastStack, type ToastItem } from "@/components/ToastStack";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { useWorkspaceSession } from "@/features/session/useWorkspaceSession";
import { useChat } from "@/features/chat/useChat";
import { turnEvidence, passagePreview, groupSessionsByDate } from "@/features/chat/format";
import { usePdfUpload } from "@/features/documents/usePdfUpload";
import { useSources } from "@/features/documents/useSources";
import { UploadCard } from "@/features/documents/UploadCard";
import { useEvidence } from "@/features/documents/useEvidence";
import type { GalleryImageItem } from "@/types";

const AiText = dynamic(() => import("@/features/chat/AiText").then(m => m.AiText));
const DocumentLibrary = dynamic(
  () => import("@/features/documents/DocumentLibrary").then((m) => m.DocumentLibrary),
  { ssr: false },
);
const LinksLibrary = dynamic(
  () => import("@/features/documents/LinksLibrary").then((m) => m.LinksLibrary),
  { ssr: false },
);
const ImageGallery = dynamic(
  () => import("@/features/documents/ImageGallery").then((m) => m.ImageGallery),
  { ssr: false },
);
const WorkspaceSettings = dynamic(
  () => import("@/features/workspace/WorkspaceSettings").then((m) => m.WorkspaceSettings),
  { ssr: false },
);
const EvidencePanel = dynamic(
  () => import("@/features/documents/EvidencePanel").then((m) => m.EvidencePanel),
  { ssr: false },
);
const DocumentPreviewDialog = dynamic(
  () => import("@/features/documents/DocumentPreviewDialog").then((m) => m.DocumentPreviewDialog),
  { ssr: false },
);
const ImageLightboxDialog = dynamic(
  () => import("@/features/documents/ImageLightboxDialog").then((m) => m.ImageLightboxDialog),
  { ssr: false },
);

type Appearance = "light" | "dark" | "system";
const PROMPT_PLACEHOLDER = "Ask anything about your documents… (@ sources, / commands)";
const UI_PREFS = "smartdoc_ui_prefs";

function useAppearance() {
  const [appearance, setAppearance] = useState<Appearance>("light");
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(UI_PREFS) || "{}")?.theme;
      // Keep the old Ink Dark choice. Both former light presets map to Light.
      if (saved === "contrast" || saved === "dark") setAppearance("dark");
      if (saved === "system") setAppearance("system");
    } catch {
      // Local storage may be unavailable.
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  function chooseAppearance(theme: Appearance) {
    setAppearance(theme);
    try {
      localStorage.setItem(UI_PREFS, JSON.stringify({ theme }));
    } catch {
      // Keep the selection for this visit.
    }
  }

  const dark = appearance === "dark" || (appearance === "system" && systemDark);
  return { appearance, chooseAppearance, theme: dark ? "dark" : "light" };
}

export default function WorkspacePage() {
  const [search, setSearch] = useState<string | null>(null);
  const [detail, setDetail] = useState(""),
    [page, setPage] = useState(1);
  const [tab, setTab] = useState("All"),
    [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState("");
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const pushToast = useCallback(
    (
      title: string,
      description?: string,
      tone: "accent" | "success" | "error" = "accent",
    ) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
    },
    [],
  );
  const [shortcutLabel, setShortcutLabel] = useState("Ctrl+K");
  const { appearance, chooseAppearance, theme } = useAppearance();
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
    "chat" | "images" | "documents" | "links" | "settings"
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

  const {
    user,
    workspaces,
    workspace,
    authChecking,
    authError,
    handleLogout,
    selectWorkspace,
    createWorkspace,
    deleteWorkspace,
    deleteAccount,
  } = useWorkspaceSession(activeRequest);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [renameError, setRenameError] = useState("");
  const [renameSaving, setRenameSaving] = useState(false);
  const [destructiveAction, setDestructiveAction] = useState<
    | { kind: "workspace"; id: string; title: string }
    | { kind: "account"; title: string }
    | null
  >(null);
  const [destructiveError, setDestructiveError] = useState("");
  const [destructiveBusy, setDestructiveBusy] = useState(false);
  const showChat = useCallback(() => {
    setActiveView("chat");
    setIsSidebarOpen(false);
  }, []);
  const {
    sessionListFailed, fetchSessions, chatSessions, turns, sessionId, loadOlder, loadSession, handleNewChat, handleAsk, stopAsking, question, setQuestion,
    topK, setTopK, asking, historyFailed, loadingMessages, activeLinkUrl, showLinkLattice, linkThinkingLabel, thinkingLabel, thinkingSteps, removeSession, renameSession,
    removeEvidence, getRevision,
  } = useChat(workspace, activeRequest, showChat, user?.id);
  const { sources, refreshFailed, fetchSources, updateSource, removeSource } = useSources(workspace, user?.id);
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

  const previousLast = useRef<string | undefined>(undefined);
  const followAnswer = useRef(true);
  useEffect(() => {
    const last = turns.at(-1);
    const sameLast = previousLast.current === last?.id;
    previousLast.current = last?.id;
    if (sameLast && !last?.streaming && !last?.isLoading) return;
    if (last?.isLoading || (!last?.streaming && !last?.renderKey)) followAnswer.current = true;
    if (!last || !followAnswer.current) return;
    const instant = last.streaming || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    chatEndRef.current?.scrollIntoView({ behavior: instant ? "instant" : "smooth", block: "end" });
  }, [turns]);

  const promptSources = useMemo(
    () => [
      {
        key: "upload-pdf",
        name: "Upload PDF",
        description: "Attach from this device (up to 4.5 MB)",
        icon: Attachment01Icon,
        attach: true,
      },
      ...sources.slice(0, 8).map((s) => ({
        key: s.id,
        name: s.title,
        description: `${s.page_count || 0} pages · ${s.status}`,
        icon: File02Icon,
      })),
    ],
    [sources],
  );
  const promptCommands = useMemo(
    () => [
      {
        key: "summarize",
        name: "/summarize",
        description: "Summarize the key points",
        prompt: "Summarize the key points of my documents",
      },
      {
        key: "findings",
        name: "/findings",
        description: "Extract key findings with citations",
        prompt: "Extract the key findings with page citations",
      },
      {
        key: "tables",
        name: "/tables",
        description: "Explain tables and numbers",
        prompt: "Explain the most important tables and numbers",
      },
      {
        key: "figures",
        name: "/figures",
        description: "Describe charts and figures",
        prompt: "Describe the key charts and figures in my documents",
      },
      {
        key: "compare",
        name: "/compare",
        description: "Compare sections or documents",
        prompt: "Compare the main ideas across the uploaded sections",
      },
    ],
    [],
  );
  const effortLabel = topK <= 3 ? "Quick" : topK >= 8 ? "Deep" : "Balanced";

  useEffect(() => {
    if (uploadError) {
      pushToast("Upload notice", uploadError, "error");
      setUploadError(null);
    }
  }, [uploadError, pushToast, setUploadError]);

  useEffect(() => {
    if (refreshFailed) {
      pushToast("Document sync", "Could not refresh documents.", "error");
    }
  }, [refreshFailed, pushToast]);

  const { pendingDelete, setPendingDelete, deleteError, deletingId, dismissDelete, confirmDelete } =
    useDeletion(getRevision, removeSession, (id) => {
      forgetUpload(id);
      removeSource(id);
      removeEvidence(id);
      setGalleryGroups((groups) => groups.filter((group) => group.source_id !== id));
      if (detail === id) setDetail("");
      if (evidenceViewer?.chunk.source_id === id) setEvidenceViewer(null);
    });

  if (authChecking && authError)
    return (
      <main data-theme={theme} className={studio + " waiting"}>
          <div className="card waitingCard">
            <StatusMark status="failed" size={24} errorColor="var(--danger)" strike={false} />
            <span>Unable to load your workspace.</span>
            <button className="primary" onClick={() => location.reload()}>Retry</button>
          </div>
      </main>
    );

  if (authChecking) return <WorkspaceSkeleton theme={theme} />;

  const pdfs = sources.filter(s => s.source_type !== "url");
  const selected = pdfs.find((s) => s.id === detail);
  const ev = evidenceViewer?.chunk;
  const matches = chatSessions.filter((s) =>
    s.title.toLowerCase().includes(search?.trim().toLowerCase() || ""),
  );
  function navigate(view: typeof activeView) {
    setIsSidebarOpen(false);
    setEvidenceViewer(null);
    if (view === "images") {
      openImagesView();
    } else if (view === "links") {
      setActiveView("links");
      void fetchSources();
    } else setActiveView(view);
  }
  function ask(text: string, sourceId?: string) {
    setDetail("");
    setLightboxImage(null);
    navigate("chat");
    setQuestion(text, sourceId);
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
      pushToast("Copied to clipboard", "Ready to paste", "success");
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
          ["links", "Links Data", Globe],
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
  const usage = <UploadNote />;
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
      <PromptBar
        voiceContext={JSON.stringify([workspace?.id, sessionId])}
        inputRef={textareaRef}
        value={question}
        onValueChange={setQuestion}
        placeholder={PROMPT_PLACEHOLDER}
        sources={promptSources}
        commands={promptCommands}
        efforts={["Quick", "Balanced", "Deep"]}
        effort={effortLabel}
        onEffortChange={(next) =>
          setTopK(next === "Quick" ? 3 : next === "Deep" ? 8 : 6)
        }
        busy={asking}
        disabled={loadingMessages || historyFailed}
        onSend={(text) => {
          void handleAsk(undefined, text);
        }}
        onStop={stopAsking}
        onAttach={() => {
          upload();
        }}
        background="var(--surface, #FAFAF8)"
        color="var(--ink, #302B28)"
        menuBackground="var(--surface, #FAFAF8)"
        sparkColor="var(--accent, #F43E01)"
        width={760}
        radius={20}
        maxRows={6}
        extraLeft={
          <button
            type="button"
            className="prompt-bar__pick"
            onClick={() => navigate("documents")}
            title="View workspace sources"
          >
            <Layers size={15} />
            <span>
              {sources.length} {sources.length === 1 ? "source" : "sources"}
            </span>
          </button>
        }
      />
      {usage}
    </div>
  );
  return (
    <div
      data-theme={theme}
      className={studio + " shell" + (dragging ? " is-dragging" : "")}
      onDragEnter={(e) => {
        if (e.dataTransfer?.types?.includes("Files")) {
          dragDepth.current += 1;
          setDragging(true);
        }
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        handleFileUpload(e.dataTransfer.files);
      }}
    >
      {dragging && (
        <div className="dropOverlay" aria-hidden="true">
          Drop a PDF to upload it to {workspace?.name || "your workspace"}
        </div>
      )}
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
      <AppSidebar
        open={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        activeView={activeView}
        onNavigate={navigate}
        onNewChat={handleNewChat}
        onOpenSearch={() => setSearch("")}
        shortcutLabel={shortcutLabel}
        groups={groupSessionsByDate(chatSessions)}
        sessionId={sessionId}
        sessionListFailed={sessionListFailed}
        onRetrySessions={fetchSessions}
        onLoadSession={loadSession}
        onRenameSession={(s) => {
          setRenameError("");
          setRenaming({ id: s.id, title: s.title });
        }}
        onDeleteSession={(s) =>
          setPendingDelete({ id: s.id, title: s.title, kind: "conversation" })
        }
        initials={initials || "U"}
        userName={user?.full_name}
        workspaceName={workspace?.name}
      />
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
                  : activeView === "links"
                    ? "Links Data"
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
        {activeView === "chat" && (
          <>
            <section className={"thread " + (!turns.length ? "empty" : "")}
              onScroll={({ currentTarget: el }) => {
                if (el.scrollTop < 80) void loadOlder();
                followAnswer.current = el.scrollHeight - el.clientHeight - el.scrollTop < 80;
              }}>
              <div className="column">
                {loadingMessages ? (
                  <div className="evidenceEmpty">
                    <StatusMark status="running" size={18} color="#F43E01" label="Loading conversation…" strike={false} />
                  </div>
                ) : historyFailed ? (
                  <p role="alert">Could not load this conversation. Select it again to retry.</p>
                ) : !turns.length ? (
                  <div className="welcome">
                    <WelcomeHeading />
                    <div className="chips">
                      {pdfs.slice(0, 3).map((s) => (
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
                    const { chunks, sources } = turnEvidence(t);
                    return t.role === "user" ? (
                      <div className="bubble" key={t.id}>
                        {t.content}
                      </div>
                    ) : (
                      <article key={t.renderKey ?? t.id}>
                        {t.isLoading ? (
                          activeLinkUrl && showLinkLattice ? (
                            <div className="linkLoaderCard">
                              <LatticeLoader
                                status="working"
                                label={linkThinkingLabel}
                                doneLabel="Done in"
                                errorLabel="Failed after"
                                pattern="orbit"
                                grid={3}
                                shape="round"
                                color="var(--accent, #F43E01)"
                                doneColor="var(--ready)"
                                errorColor="var(--danger)"
                                cellSize={5}
                                gap={2}
                                fontSize={14}
                                step={90}
                                idleOpacity={0.15}
                                showTimer
                              />
                              <span className="linkLoaderUrl" title={activeLinkUrl}>
                                <Globe size={13} aria-hidden="true" />
                                <span>{activeLinkUrl}</span>
                              </span>
                            </div>
                          ) : (
                            <ThoughtLine
                              working
                              label={thinkingLabel}
                              steps={thinkingSteps}
                              glyph="sparkle"
                              color="var(--ink)"
                              glyphColor="#F43E01"
                              fontSize={14}
                              breathDepth={theme === "dark" ? 0.18 : 0.45}
                              shimmer={false}
                              collapsible
                              showTimer
                            />
                          )
                        ) : (
                          <>
                            <div className="turnBrand">
                              <BrandMark size={19} />
                              <span>SmartDoc</span>
                            </div>
                            <AiText text={t.content} streaming={t.streaming} citations={chunks}
                              onCite={openEvidenceViewer} />
                            {!t.streaming && <>
                              {Array.from(chunks, ([n, c]) =>
                                c.kind === "image" && c.image_url ? (
                                  <button className="answerFigure" key={c.parent_id}
                                    onClick={() => openEvidenceViewer(c, n)}>
                                    <AuthenticatedImage src={c.image_url} alt={c.content_preview || c.source_title} />
                                    <span>[{n}] {c.source_title} · Page {c.page_number}</span>
                                  </button>
                                ) : null,
                              )}
                              {sources && (
                                <div className="answerSources">
                                  <small>{sources.cited ? "Cited sources" : "Related passages"}</small>
                                  {sources.groups.map((rows) => (
                                    <div key={rows[0][1].source_id}>
                                      <strong>{rows[0][1].source_title}</strong>
                                      {rows.map(([n, c]) => (
                                        <button key={c.parent_id} onClick={() => openEvidenceViewer(c, n)}>
                                          <b>{n}</b>
                                          {!c.source_url && c.page_number && <small>p. {c.page_number}</small>}
                                          <span dir="auto">{passagePreview(c)}</span>
                                        </button>
                                      ))}
                                    </div>
                                  ))}
                                </div>
                              )}
                              <button onClick={() => copy(t.content, t.id)}>
                                {copied === t.id ? <Check /> : <Copy />}
                                {copied === t.id ? "Copied" : "Copy"}
                              </button>
                            </>}
                          </>
                        )}
                      </article>
                    );
                  })
                )}
                {transfers}
                <div ref={chatEndRef} />
                {!turns.length && composer}
              </div>
            </section>
            {turns.length > 0 && composer}
          </>
        )}

        {activeView === "documents" && (
          <DocumentLibrary sources={pdfs} usage={usage} uploadButton={uploadButton}
            ask={ask} inspect={inspect} deletingId={deletingId}
            onDelete={({ id, title }) => setPendingDelete({ id, title, kind: "document" })} />
        )}
        {activeView === "links" && (
          <LinksLibrary
            sources={sources}
            deletingId={deletingId}
            onRefresh={() => void fetchSources()}
            onAsk={ask}
            onDelete={(src) => setPendingDelete({ id: src.id, title: src.title, kind: "document" })}
            onCopy={(value, key) => void copy(value, key)}
            copied={copied}
          />
        )}
        {activeView === "images" && (
          <ImageGallery galleryGroups={galleryGroups} loadingGallery={loadingGallery}
            fetchGallery={fetchGallery} ask={ask} onOpen={(item, indexInDoc) => {
              setZoom(1);
              setLightboxImage({ item, indexInDoc });
            }} />
        )}
        {activeView === "settings" && (
          <WorkspaceSettings
            appearance={appearance}
            chooseAppearance={chooseAppearance}
            user={user}
            workspaces={workspaces}
            workspace={workspace}
            onSelectWorkspace={(ws) => {
              selectWorkspace(ws);
              handleNewChat();
              setDetail("");
              setEvidenceViewer(null);
            }}
            onCreateWorkspace={async (name, description) => {
              const created = await createWorkspace(name, description);
              handleNewChat();
              setDetail("");
              setEvidenceViewer(null);
              return created;
            }}
            onDeleteWorkspace={(ws) => {
              setDestructiveError("");
              setDestructiveAction({ kind: "workspace", id: ws.id, title: ws.name });
            }}
            onDeleteAccount={() => {
              setDestructiveError("");
              setDestructiveAction({ kind: "account", title: user?.email || "your account" });
            }}
            topK={topK}
            setTopK={setTopK}
            handleLogout={handleLogout}
            usage={usage}
            onNotify={(title, description) => pushToast(title, description, "success")}
          />
        )}
        <nav className="mobile tabs">{nav}</nav>
      </main>
      {ev && (
        <EvidencePanel
          chunk={ev}
          citationIndex={evidenceViewer?.citationIndex}
          tab={tab}
          setTab={setTab}
          zoomControls={zoomControls}
          renderPreview={preview}
          pageEvidence={pageEvidence}
          loadingPageEvidence={loadingPageEvidence}
          copied={copied}
          onCopy={(value, key) => void copy(value, key)}
          onAsk={ask}
          onInspect={inspect}
          onClose={() => setEvidenceViewer(null)}
        />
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
        <DocumentPreviewDialog
          source={selected}
          page={page}
          setPage={setPage}
          deletingId={deletingId}
          zoomControls={zoomControls}
          renderPreview={preview}
          onAsk={ask}
          onDelete={(src) => setPendingDelete({ id: src.id, title: src.title, kind: "document" })}
          onClose={() => setDetail("")}
        />
      )}
      {renaming && (
        <Dialog
          className="renameDialog"
          label="Rename conversation"
          icon={<Pencil aria-hidden="true" />}
          close={() => !renameSaving && setRenaming(null)}
        >
          <form
            className="renameForm"
            onSubmit={async (e) => {
              e.preventDefault();
              if (renameSaving) return;
              setRenameSaving(true);
              setRenameError("");
              try {
                await renameSession(renaming.id, renaming.title);
                pushToast("Conversation renamed", renaming.title.trim(), "success");
                setRenaming(null);
              } catch (err) {
                setRenameError(err instanceof Error ? err.message : "Could not rename conversation.");
              } finally {
                setRenameSaving(false);
              }
            }}
          >
            <div className="renameField">
              <div className="renameFieldMeta">
                <label htmlFor="rename-conversation-input">Conversation title</label>
                <span className="renameCount" aria-live="polite">
                  {renaming.title.length}/150
                </span>
              </div>
              <input
                id="rename-conversation-input"
                autoFocus
                maxLength={150}
                placeholder="Enter a clear title for this chat"
                value={renaming.title}
                onChange={(e) => setRenaming({ ...renaming, title: e.target.value })}
              />
            </div>
            {renameError && <p className="renameError" role="alert">{renameError}</p>}
            <div className="renameActions">
              <button type="button" className="outlined" disabled={renameSaving} onClick={() => setRenaming(null)}>
                Cancel
              </button>
              <button
                type="submit"
                className="primary"
                disabled={renameSaving || !renaming.title.trim()}
              >
                {renameSaving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
      {destructiveAction && (
        <Dialog
          destructive
          label={destructiveAction.kind === "account" ? "Delete account?" : "Delete workspace?"}
          close={() => !destructiveBusy && setDestructiveAction(null)}
        >
          <p className="deleteTitle">{destructiveAction.title}</p>
          <p>
            {destructiveAction.kind === "account"
              ? "This will permanently delete your account, all workspaces, uploaded PDFs, indexed vectors, and chat history."
              : "This will permanently delete this workspace and all its PDFs, vectors, and conversations."}
          </p>
          {destructiveError && <p className="deleteError" role="alert">{destructiveError}</p>}
          <div className="deleteActions">
            <button autoFocus className="outlined" disabled={destructiveBusy} onClick={() => setDestructiveAction(null)}>
              Cancel
            </button>
            <HoldButton
              size="sm"
              radius={10}
              backgroundColor="var(--sub)"
              fillColor="#B3261E"
              textColor="var(--ink)"
              fillTextColor="#FAFAF8"
              holdTime={1200}
              doneLabel="Deleting…"
              resetAfter={0}
              disabled={destructiveBusy}
              onHold={() => {
                if (destructiveBusy) return;
                setDestructiveBusy(true);
                setDestructiveError("");
                const action = destructiveAction;
                const task =
                  action.kind === "account"
                    ? deleteAccount()
                    : deleteWorkspace(action.id).then(() => {
                      handleNewChat();
                      setDetail("");
                      setEvidenceViewer(null);
                      setDestructiveAction(null);
                      pushToast("Workspace deleted", action.title, "success");
                    });
                void task
                  .catch((err) => {
                    setDestructiveError(err instanceof Error ? err.message : "Deletion failed.");
                  })
                  .finally(() => setDestructiveBusy(false));
              }}
            >
              {destructiveBusy
                ? "Deleting…"
                : destructiveAction.kind === "account"
                  ? "Hold to delete account"
                  : "Hold to delete workspace"}
            </HoldButton>
          </div>
        </Dialog>
      )}
      {pendingDelete && (
        <Dialog destructive label={`Delete ${pendingDelete.kind}?`} close={dismissDelete}>
          <p className="deleteTitle">{pendingDelete.title}</p>
          <p>
            {pendingDelete.kind === "conversation"
              ? "All messages in this conversation will be permanently deleted. Your documents will stay in the workspace."
              : "This source and its searchable evidence will be permanently deleted. Your conversations will stay in the workspace."}
          </p>
          {deleteError && <p className="deleteError" role="alert">{deleteError}</p>}
          <div className="deleteActions">
            <button autoFocus className="outlined" disabled={!!deletingId} onClick={dismissDelete}>Cancel</button>
            <HoldButton
              size="sm"
              radius={10}
              backgroundColor="var(--sub)"
              fillColor="#B3261E"
              textColor="var(--ink)"
              fillTextColor="#FAFAF8"
              holdTime={1200}
              doneLabel="Deleting…"
              resetAfter={0}
              disabled={!!deletingId}
              onHold={() => {
                void confirmDelete();
              }}
            >
              {deletingId ? "Deleting…" : `Hold to delete ${pendingDelete.kind}`}
            </HoldButton>
          </div>
        </Dialog>
      )}
      {lightboxImage && (
        <ImageLightboxDialog
          item={lightboxImage.item}
          indexInDoc={lightboxImage.indexInDoc}
          zoom={zoom}
          zoomControls={zoomControls}
          onInspect={inspect}
          onAsk={ask}
          onClose={() => setLightboxImage(null)}
        />
      )}
      <ToastStack
        toasts={toasts}
        onClose={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </div>
  );
}

function WelcomeHeading() {
  return (
    <>
      <div className="flex justify-center mb-4">
        <BrandMark size={38} />
      </div>
      <h1>What would you like to explore?</h1>
      <p>
        Upload a document or ask a question about your knowledge
        base.
      </p>
    </>
  );
}

function UploadNote() {
  return (
    <p className="meta">
      One PDF up to 4.5 MB · Auto-delete after 7 days
    </p>
  );
}

function WorkspaceSkeleton({ theme }: { theme: string }) {
  return (
    <div data-theme={theme} className={studio + " shell workspaceSkeleton"} aria-busy="true"
      role="status" aria-label="Loading workspace">
      <div className="app-sb app-sb--desktop" aria-hidden="true">
        <div className="app-sb__inner">
          <div className="app-sb__head"><i className="skIcon" /><i /></div>
          <div className="app-sb__actions">
            <i className="skAction" />
            <div className="skRow"><i className="skIcon" /><i /></div>
          </div>
          <div className="app-sb__nav">
            {[64, 112, 86, 72].map(width => (
              <div key={width} className="skRow"><i className="skIcon" /><i style={{ width }} /></div>
            ))}
          </div>
          <div className="app-sb__history">
            {[40, 164, 130, 184, 108].map(width => <i key={width} style={{ width }} />)}
          </div>
          <div className="app-sb__profile">
            <i className="skAvatar" />
            <div className="app-sb__profile-copy"><i /><i /></div>
            <i className="skIcon" />
          </div>
        </div>
      </div>
      <div className="stage" aria-hidden="true">
        <div className="row top"><i className="mobile skIcon" /><i /><i /></div>
        <div className="thread empty">
          <div className="column">
            <div className="welcome">
              <WelcomeHeading />
              <div className="chips" />
            </div>
            <div className="composerArea">
              <div className="prompt-bar">
                <div className="prompt-bar__field">
                  <div className="prompt-bar__input skInput">{PROMPT_PLACEHOLDER}<i /></div>
                  <div className="prompt-bar__bar">
                    <i className="skAvatar" /><i /><i /><i className="skIcon" /><i className="skAvatar" />
                  </div>
                </div>
              </div>
              <UploadNote />
            </div>
          </div>
        </div>
        <div className="mobile tabs">
          {[0, 1, 2, 3].map(key => <div key={key}><i className="skIcon" /><i /></div>)}
        </div>
      </div>
    </div>
  );
}
