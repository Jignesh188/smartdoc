import { useState, type ReactNode } from "react";
import { FileText, Trash2 } from "lucide-react";
import type { SourceItem } from "@/types";
import { formatFileSize, sourceStatus, SourceStatus } from "./SourceStatus";

interface Props {
  sources: SourceItem[];
  usage: ReactNode;
  uploadButton: ReactNode;
  ask: (text: string) => void;
  inspect: (id: string) => void;
  deletingId: string | null;
  onDelete: (source: SourceItem) => void;
}

export function DocumentLibrary({ sources, usage, uploadButton, ask, inspect, deletingId, onDelete }: Props) {
  const [filter, setFilter] = useState("All"),
    [sort, setSort] = useState("Upload date");
  const docs = sources
    .filter((s) => filter === "All" || sourceStatus(s) === filter)
    .sort((a, b) =>
      sort === "Name"
        ? a.title.localeCompare(b.title)
        : sort === "File size"
          ? b.file_size_bytes - a.file_size_bytes
          : 0,
    );
  return (
    <section className="library">
      <h1>My Documents</h1>
      <p>Manage the documents available to your AI workspace.</p>
      <div className="card drop">
        <div>
          <b>Drop a PDF here or paste from your clipboard</b>
          {usage}
        </div>
        {uploadButton}
      </div>
      <div className="row filters">
        <div className="chips">
          {["All", "Ready", "Processing", "Failed"].map((x) => (
            <button
              key={x}
              className={filter === x ? "chosen" : ""}
              onClick={() => setFilter(x)}
            >
              {x}
            </button>
          ))}
        </div>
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
              <button disabled={s.status !== "indexed"} onClick={() => ask("In " + s.title + ", ")}>Ask</button>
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
