"use client";

import type { ReactNode } from "react";
import { Dialog } from "@/components/Dialog";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import { AiText } from "@/features/chat/AiText";
import type { GalleryImageItem } from "@/types";

interface ImageLightboxDialogProps {
  item: GalleryImageItem;
  indexInDoc: number;
  zoom: number;
  zoomControls: ReactNode;
  onInspect: (sourceId: string, pageNumber: number) => void;
  onAsk: (text: string, sourceId?: string) => void;
  onClose: () => void;
}

/** Modal lightbox for viewing an extracted PDF figure at full resolution. */
export function ImageLightboxDialog({
  item,
  indexInDoc,
  zoom,
  zoomControls,
  onInspect,
  onAsk,
  onClose,
}: ImageLightboxDialogProps) {
  return (
    <Dialog
      wide
      label={`Figure ${indexInDoc + 1} · ${item.source_title}`}
      close={onClose}
    >
      {zoomControls}
      <div className="preview">
        <div style={{ width: `${zoom * 100}%` }}>
          <AuthenticatedImage src={item.image_url} alt="Expanded figure" />
        </div>
      </div>
      <AiText text={item.caption} />
      <button onClick={() => onInspect(item.source_id, item.page_number || 1)}>
        Open source document
      </button>
      <button
        onClick={() =>
          onAsk(`Explain the figure on page ${item.page_number} of ${item.source_title}`, item.source_id)
        }
      >
        Ask about image
      </button>
    </Dialog>
  );
}
