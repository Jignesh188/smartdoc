import { authFetch, getApiUrl } from "./auth";
import type { SourceItem } from "@/types";

export const MAX_PDF_SIZE_BYTES = 4_500_000;
const sizeError = "Please upload a PDF smaller than or equal to 4.5 MB.";

export function selectedPdf(files: ArrayLike<File>): File {
  if (files.length !== 1) throw new Error("Choose one PDF at a time.");
  const file = files[0];
  if (!file.size) throw new Error("This PDF is empty.");
  if (file.size > MAX_PDF_SIZE_BYTES) throw new Error(sizeError);
  if (
    file.name !== file.name.trim() ||
    file.name.length > 255 ||
    !/^[^\\/\x00-\x1f\x7f]*[^\s.\\/\x00-\x1f\x7f][^\\/\x00-\x1f\x7f]*\.pdf$/i.test(file.name) ||
    (file.type && file.type.toLowerCase() !== "application/pdf")
  )
    throw new Error("Choose a valid .pdf file.");
  return file;
}

export async function uploadPdf(file: File, workspaceId: string): Promise<SourceItem> {
  const params = new URLSearchParams({workspace_id: workspaceId, filename: file.name});
  let response: Response;
  try {
    response = await authFetch(getApiUrl() + "/api/v1/sources/upload?" + params, {
      method: "POST", body: file, headers: {"Content-Type": "application/pdf"},
      signal: AbortSignal.timeout(310_000),
    });
  } catch (error) {
    throw new Error(error instanceof Error && error.name === "TimeoutError"
      ? "Document processing timed out. Check your documents before uploading again."
      : "Connection interrupted. Check your documents before uploading again.");
  }
  if (response.status === 413) throw new Error(sizeError);
  if (response.status === 504) throw new Error("Document processing timed out. Check your documents.");
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.id || (body.status !== "indexed" && !(body.status === "pending" && body.warnings?.length)) || body.workspace_id !== workspaceId)
    throw new Error(typeof body?.detail === "string" ? body.detail : "Could not confirm document indexing.");
  return body;
}
