import { useCallback, useRef, useState } from "react";
import { authFetch, getApiUrl } from "@/lib/auth";
import type { GalleryDocumentGroup, PageEvidenceItem, RetrievedChunk, WorkspaceItem } from "@/types";

interface EvidenceViewerState {
  chunk: RetrievedChunk;
  citationIndex: number;
}

export function useEvidence(workspace: WorkspaceItem | null, setTab: (s: string) => void,
  setZoom: (n: number) => void, report: (message: string) => void) {
  const evidenceRequest = useRef(0);
  const galleryRequest = useRef(0);
  const [evidenceViewer, setEvidenceViewer] =
    useState<EvidenceViewerState | null>(null);
  const [pageEvidence, setPageEvidence] = useState<PageEvidenceItem[]>([]);
  const [loadingPageEvidence, setLoadingPageEvidence] = useState(false);

  const [galleryGroups, setGalleryGroups] = useState<GalleryDocumentGroup[]>(
    [],
  );
  const [loadingGallery, setLoadingGallery] = useState(false);
  const openEvidenceViewer = useCallback(
    async (chunk: RetrievedChunk, citationIndex: number) => {
      const revision = ++evidenceRequest.current;
      setTab("All");
      setZoom(1);
      setEvidenceViewer({ chunk, citationIndex });
      setPageEvidence([]);
      if (!chunk.source_id || !chunk.page_number) {
        setLoadingPageEvidence(false);
        return;
      }

      setLoadingPageEvidence(true);
      try {
        const items: PageEvidenceItem[] = [];
        const url = `${getApiUrl()}/api/v1/sources/${chunk.source_id}/pages/${chunk.page_number}/evidence`;
        while (revision === evidenceRequest.current) {
          const res = await authFetch(`${url}?limit=200&offset=${items.length}`);
          if (!res.ok) throw new Error();
          const page: PageEvidenceItem[] = await res.json();
          items.push(...page);
          if (page.length < 200) break;
        }
        if (revision === evidenceRequest.current) setPageEvidence(items);
      } catch {
        if (revision === evidenceRequest.current) report("Page evidence unavailable. Showing the cited excerpt.");
      } finally {
        if (revision === evidenceRequest.current) setLoadingPageEvidence(false);
      }
    },
    [setTab, setZoom, report],
  );

  const fetchGallery = useCallback(async () => {
    if (!workspace) return;
    const revision = ++galleryRequest.current;
    setLoadingGallery(true);
    try {
      const groups = new Map<string, GalleryDocumentGroup>();
      const url = `${getApiUrl()}/api/v1/sources/images/gallery?workspace_id=${workspace.id}`;
      for (let offset = 0; revision === galleryRequest.current; offset += 200) {
        const res = await authFetch(`${url}&limit=200&offset=${offset}`);
        if (!res.ok) throw new Error();
        if (revision !== galleryRequest.current) return;
        const page: GalleryDocumentGroup[] = await res.json();
        let count = 0;
        for (const group of page) {
          count += group.images.length;
          const previous = groups.get(group.source_id);
          if (previous) previous.images.push(...group.images);
          else groups.set(group.source_id, group);
        }
        if (count < 200) break;
      }
      if (revision === galleryRequest.current) setGalleryGroups(Array.from(groups.values()));
    } catch {
      if (revision === galleryRequest.current) report("Could not load the image gallery. Please try again.");
    } finally {
      if (revision === galleryRequest.current) setLoadingGallery(false);
    }
  }, [workspace, report]);

  return { evidenceViewer, setEvidenceViewer, pageEvidence, loadingPageEvidence,
    galleryGroups, setGalleryGroups, loadingGallery, fetchGallery, openEvidenceViewer };
}
