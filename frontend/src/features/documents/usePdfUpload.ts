import { useCallback, useEffect, useRef, useState } from "react";
import type { SourceItem, WorkspaceItem } from "@/types";
import { selectedPdf, uploadPdf } from "@/lib/pdfUpload";

type UploadState =
  | { status: "idle" }
  | { status: "processing"; file: File }
  | { status: "ready"; source: SourceItem };

export function usePdfUpload(workspace: WorkspaceItem | null, showChat: () => void,
  updateSource: (source: SourceItem) => void) {
  const [state, setState] = useState<UploadState>({ status: "idle" });
  const [uploadError, setUploadError] = useState<string | null>(null);
  const active = useRef(false);

  const handleFileUpload = useCallback(async (files: FileList | null) => {
    if (!workspace || !files?.length || active.current) return;
    active.current = true;
    setUploadError(null);
    try {
      const file = selectedPdf(files);
      setState({ status: "processing", file });
      showChat();
      const source = await uploadPdf(file, workspace.id);
      updateSource(source);
      setState({ status: "ready", source });
    } catch (err) {
      setState({ status: "idle" });
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      active.current = false;
    }
  }, [workspace, showChat, updateSource]);

  useEffect(() => {
    function paste(e: ClipboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      const files = e.clipboardData?.files;
      if (!files?.length) return;
      const hasPdf = Array.from(files).some(
        (file) => file.type.toLowerCase() === "application/pdf" || /\.pdf$/i.test(file.name),
      );
      if (!hasPdf) return;
      e.preventDefault();
      void handleFileUpload(files);
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [handleFileUpload]);

  const receipt = state.status === "ready" && state.source.workspace_id === workspace?.id ? state.source : null;
  const sending = state.status === "processing" ? state.file : null;
  return { receipt, sending, uploadError, setUploadError, handleFileUpload,
    forgetUpload: (id: string) => setState(prev =>
      prev.status === "ready" && prev.source.id === id ? { status: "idle" } : prev),
    dismissUpload: () => setState({ status: "idle" }) };
}
