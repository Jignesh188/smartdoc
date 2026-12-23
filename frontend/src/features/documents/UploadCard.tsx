import { FileText, X } from "lucide-react";
import type { SourceItem } from "@/types";

import { formatBytes } from "./SourceStatus";

export function UploadCard({receipt, sending, onDismiss}: {
  receipt: SourceItem | null;
  sending: File | null;
  onDismiss: () => void;
}) {
  if (!sending && !receipt) return null;
  return (
    <div className="card transfer row" aria-live="polite">
      <FileText />
      <div className="grow">
        <b>{sending?.name ?? receipt?.original_filename}</b>
        <small>{formatBytes(sending?.size ?? receipt?.file_size_bytes ?? 0)}</small>
        {sending && <><progress aria-label="Processing document" /><small>Processing document...</small></>}
        {receipt && <>
          <small>{receipt.status === "failed" ? "Image processing ended without searchable content."
            : receipt.status === "pending" ? "PDF saved. Search will be available after indexing."
            : receipt.warnings?.length ? "Document searchable with partial image coverage."
            : "Document ready. You can now ask questions."}</small>
          {receipt.warnings?.map(message => <small key={message}>{message}</small>)}
          <small>{receipt.page_count} pages · {receipt.chunk_count} chunks · ~{receipt.tokens.toLocaleString()} tokens</small>
        </>}
      </div>
      {!sending && <button aria-label="Dismiss" onClick={onDismiss}><X /></button>}
    </div>
  );
}
