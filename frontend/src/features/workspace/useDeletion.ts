import { useState } from "react";
import { authFetch, getApiUrl } from "@/lib/auth";

export function useDeletion(getRevision: () => number, removeSession: (id: string, revision: number) => void,
  onDocumentDeleted: (id: string) => void) {
  const [pendingDelete, setPendingDelete] = useState<{
    id: string; title: string; kind: "conversation" | "document";
  } | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const dismissDelete = () => {
    if (deletingId) return;
    setPendingDelete(null);
    setDeleteError("");
  };

  const confirmDelete = async () => {
    if (!pendingDelete || deletingId) return;
    const { id, kind } = pendingDelete;
    const revision = getRevision();
    const path = kind === "conversation" ? "chat/sessions" : "sources";
    setDeletingId(id);
    setDeleteError("");
    try {
      const res = await authFetch(`${getApiUrl()}/api/v1/${path}/${encodeURIComponent(id)}`, { method: "DELETE", signal: AbortSignal.timeout(30000) });
      if (!res.ok && res.status !== 404) throw new Error();
      if (kind === "conversation") {
        removeSession(id, revision);
      } else {
        onDocumentDeleted(id);
      }
      setPendingDelete(null);
    } catch {
      setDeleteError(`Could not delete this ${kind}. Please try again.`);
    } finally {
      setDeletingId(null);
    }
  };

  return { pendingDelete, setPendingDelete, deleteError, deletingId, dismissDelete, confirmDelete };
}
