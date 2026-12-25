import { FileText, X } from "lucide-react";
import CallChip from "@/components/rb/CallChip";
import type { SourceItem } from "@/types";
import { formatBytes } from "./SourceStatus";

export function UploadCard({
  receipt,
  sending,
  onDismiss,
}: {
  receipt: SourceItem | null;
  sending: File | null;
  onDismiss: () => void;
}) {
  if (!sending && !receipt) return null;

  const chipStatus = sending
    ? "running"
    : receipt?.status === "failed"
      ? "error"
      : receipt?.status === "indexed"
        ? "done"
        : "running";

  const fileName = sending?.name ?? receipt?.original_filename ?? "document.pdf";
  const shortName =
    fileName.length > 30 ? fileName.slice(0, 27) + "…" : fileName;

  return (
    <div className="card transfer row" aria-live="polite">
      <FileText />
      <div className="grow">
        <b>{fileName}</b>
        <small>
          {formatBytes(sending?.size ?? receipt?.file_size_bytes ?? 0)}
        </small>
        <div className="uploadChipRow">
          <CallChip
            icon="file"
            name={
              sending
                ? "uploading"
                : receipt?.status === "failed"
                  ? "failed"
                  : receipt?.status === "pending"
                    ? "queued"
                    : "indexed"
            }
            argument={shortName}
            status={chipStatus}
            expectedMs={4500}
            size={30}
            radius={9}
            color="#302B28"
            surfaceColor="#F3F3EE"
            progressColor="#F43E01"
            doneColor="#167347"
            errorColor="#B3261E"
            showTimer
          />
        </div>
        {receipt && (
          <>
            <small>
              {receipt.status === "failed"
                ? "Image processing ended without searchable content."
                : receipt.status === "pending"
                  ? "PDF saved. Search will be available after indexing."
                  : receipt.warnings?.length
                    ? "Document searchable with partial image coverage."
                    : "Document ready. You can now ask questions."}
            </small>
            {receipt.warnings?.map((message) => (
              <small key={message}>{message}</small>
            ))}
            <small>
              {receipt.page_count} pages · {receipt.chunk_count} chunks · ~
              {receipt.tokens.toLocaleString()} tokens
            </small>
          </>
        )}
      </div>
      {!sending && (
        <button aria-label="Dismiss" onClick={onDismiss}>
          <X />
        </button>
      )}
    </div>
  );
}
