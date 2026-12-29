import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { FileText, Trash2 } from "lucide-react";
import JellyRadio from "@/components/rb/JellyRadio";
import type { SourceItem } from "@/types";
import { formatFileSize, sourceStatus, SourceStatus } from "./SourceStatus";

const FolderFloat = dynamic(() => import("@/components/rb/FolderFloat"), {
  ssr: false,
});

interface Props {
  sources: SourceItem[];
  usage: ReactNode;
  uploadButton: ReactNode;
  ask: (text: string, sourceId?: string) => void;
  inspect: (id: string) => void;
  deletingId: string | null;
  onDelete: (source: SourceItem) => void;
}

export function DocumentLibrary({
  sources,
  usage,
  uploadButton,
  ask,
  inspect,
  deletingId,
  onDelete,
}: Props) {
  const [filter, setFilter] = useState("All"),
    [sort, setSort] = useState("Upload date");
  const docs = sources
    .filter((s) => filter === "All" || sourceStatus(s) === filter)
    .sort((a, b) =>
      sort === "Name"
        ? a.title.localeCompare(b.title)
        : sort === "File size"
          ? b.file_size_bytes - a.file_size_bytes
          : (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0),
    );

  const folderItems = sources.slice(0, 5).map((s) => ({
    label: s.title.length > 22 ? s.title.slice(0, 20) + "…" : s.title,
    value: s.id,
  }));

  return (
    <section className="library">
      <div className="libraryHero">
        <div className="libraryHero__copy">
          <h1>My Documents</h1>
          <p>Manage the documents available to your AI workspace.</p>
          <div className="card drop">
            <div>
              <b>Drop a PDF here or paste from your clipboard</b>
              {usage}
            </div>
            {uploadButton}
          </div>
        </div>
        {sources.length > 0 && (
          <div className="libraryHero__folder" aria-label="Quick document folder">
            <FolderFloat
              items={folderItems}
              label="Workspace PDFs"
              sublabel={`${sources.length} ${sources.length === 1 ? "document" : "documents"}`}
              trigger="hover"
              closeOnSelect
              physics
              drift={0.45}
              folderColor="#C23101"
              frontColor="#F43E01"
              paperColor="var(--surface)"
              itemColor="var(--surface)"
              itemTextColor="var(--ink)"
              labelColor="#FAFAF8"
              width={182}
              height={126}
              spread={160}
              lift={22}
              onSelect={(value) => inspect(value)}
            />
          </div>
        )}
      </div>
      <div className="row filters">
        <JellyRadio
          ariaLabel="Filter documents by status"
          items={["All", "Ready", "Processing", "Failed"]}
          value={filter}
          onChange={(val) => setFilter(val)}
          size="sm"
          chipColor="var(--sub)"
          activeColor="var(--chip-active)"
          textColor="var(--ink)"
          activeTextColor="var(--chip-active-text)"
          swell={0.12}
          barge={3}
        />
        <select
          aria-label="Sort documents"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          {["Upload date", "Name", "File size"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="card records">
        <div className="record headings">
          <span>Document name</span>
          <span>File size</span>
          <span>Pages</span>
          <span>Uploaded</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        {!docs.length && <p className="center">No documents here yet.</p>}
        {docs.map((s) => (
          <div className="record" key={s.id}>
            <strong>
              <FileText />
              {s.title}
            </strong>
            <span>{formatFileSize(s)}</span>
            <span>
              {s.page_count || "—"} <span className="mobile">pages</span>
            </span>
            <span>{new Date(s.created_at).toLocaleDateString()}</span>
            <SourceStatus source={s} />
            <div className="inline">
              <button
                disabled={s.status !== "indexed"}
                onClick={() => ask("In " + s.title + ", ", s.id)}
              >
                Ask
              </button>
              <button onClick={() => inspect(s.id)}>Details</button>
              <button
                aria-label={"Delete " + s.title}
                disabled={!!deletingId}
                onClick={() => onDelete(s)}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
