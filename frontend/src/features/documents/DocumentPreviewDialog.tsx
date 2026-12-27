"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { Dialog } from "@/components/Dialog";
import { SourceStatus, formatFileSize } from "@/features/documents/SourceStatus";
import type { SourceItem } from "@/types";

interface DocumentPreviewDialogProps {
  source: SourceItem;
  page: number;
  setPage: (value: number) => void;
  deletingId: string | null;
  zoomControls: ReactNode;
  renderPreview: (sourceId: string, pageNumber: number) => ReactNode;
  onAsk: (text: string, sourceId?: string) => void;
  onDelete: (source: SourceItem) => void;
  onClose: () => void;
}

/** Modal displaying document metadata, chunk counts, and paginated page previews. */
export function DocumentPreviewDialog({
  source,
  page,
  setPage,
  deletingId,
  zoomControls,
  renderPreview,
  onAsk,
  onDelete,
  onClose,
}: DocumentPreviewDialogProps) {
  return (
    <Dialog wide label={source.title} close={onClose}>
      <small>
        {formatFileSize(source)} · {source.page_count} pages ·{" "}
        {source.detected_language.toUpperCase()} · {source.chunk_count} indexed chunks
      </small>
      <SourceStatus source={source} />
      {source.warnings?.map((warning) => (
        <p key={warning}>{warning}</p>
      ))}
      <div className="row controls">
        <button
          className="primary"
          disabled={source.status !== "indexed"}
          onClick={() => onAsk(`In ${source.title}, `, source.id)}
        >
          Ask questions
        </button>
        <button disabled={!!deletingId} onClick={() => onDelete(source)}>
          <Trash2 />
          Delete document
        </button>
      </div>
      <p>
        {source.text_chunk_count} text chunks · {source.table_chunk_count} table chunks ·{" "}
        {source.image_chunk_count} image chunks
      </p>
      {source.delete_at && (
        <small>Auto-deletes {new Date(source.delete_at).toLocaleString()}</small>
      )}
      {!!source.page_count && source.status === "indexed" && (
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
              Page {page} of {source.page_count}
              <button
                disabled={page >= source.page_count}
                aria-label="Next page"
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight />
              </button>
            </div>
            {zoomControls}
          </div>
          {renderPreview(source.id, page)}
        </>
      )}
    </Dialog>
  );
}
