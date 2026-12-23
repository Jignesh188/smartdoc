import type { SourceItem } from "@/types";

export const formatBytes = (bytes: number) => bytes < 10000 ? bytes + " bytes" : (bytes / 1e6).toFixed(2) + " MB";
export const formatFileSize = (s: SourceItem) => formatBytes(s.file_size_bytes);
export const sourceStatus = (s: SourceItem) =>
  s.status === "indexed" ? "Ready" : s.status === "failed" ? "Failed" : "Processing";

export function SourceStatus({ source }: { source: SourceItem }) {
  return <div>
    <span className={"tag " + source.status}>{source.status === "indexed" && source.warnings?.length ? "Partially indexed" : sourceStatus(source)}</span>
    {source.warnings?.map(message => <small key={message}>{message}</small>)}
    {source.error_message && <small className="error">{source.error_message}</small>}
  </div>;
}
