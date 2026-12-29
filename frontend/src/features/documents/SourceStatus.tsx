import StatusMark from "@/components/rb/StatusMark";
import type { SourceItem } from "@/types";

export const formatBytes = (bytes: number) =>
  bytes < 10000 ? bytes + " bytes" : (bytes / 1e6).toFixed(2) + " MB";
export const formatFileSize = (s: SourceItem) => formatBytes(s.file_size_bytes);
export const sourceStatus = (s: SourceItem) =>
  s.status === "indexed"
    ? "Ready"
    : s.status === "failed"
      ? "Failed"
      : "Processing";

function markStatus(s: SourceItem): "pending" | "running" | "done" | "failed" {
  if (s.status === "indexed") return "done";
  if (s.status === "failed") return "failed";
  if (s.status === "pending") return "pending";
  return "running";
}

export function SourceStatus({ source }: { source: SourceItem }) {
  const text =
    source.status === "indexed" && source.warnings?.length
      ? "Partially indexed"
      : sourceStatus(source);
  return (
    <div>
      <span className={"tag statusRow " + source.status}>
        <StatusMark
          status={markStatus(source)}
          size={15}
          strokeWidth={2.2}
          strike={false}
          color={source.status === "processing" ? "var(--warn)" : "currentColor"}
          doneColor="var(--ready)"
          errorColor="var(--danger)"
        />
        {text}
      </span>
      {source.warnings?.map((message) => (
        <small key={message}>{message}</small>
      ))}
      {source.error_message && (
        <small className="error">{source.error_message}</small>
      )}
    </div>
  );
}
