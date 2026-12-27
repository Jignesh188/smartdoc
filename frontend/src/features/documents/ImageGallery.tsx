import { AiText } from "@/features/chat/AiText";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import StatusMark from "@/components/rb/StatusMark";
import { AuthenticatedImage } from "@/components/AuthenticatedImage";
import type { GalleryDocumentGroup, GalleryImageItem } from "@/types";

interface Props {
  galleryGroups: GalleryDocumentGroup[];
  loadingGallery: boolean;
  fetchGallery: () => void;
  ask: (text: string, sourceId?: string) => void;
  onOpen: (item: GalleryImageItem, index: number) => void;
}

export function ImageGallery({ galleryGroups, loadingGallery, fetchGallery, ask, onOpen }: Props) {
  const [galleryFilter, setGalleryFilter] = useState("");
  return (
    <section className="library">
      <h1>Extracted Images</h1>
      <p>Figures, charts and diagrams from your documents.</p>
      <div className="row filters">
        <select
          aria-label="Filter by document"
          value={galleryFilter}
          onChange={(e) => setGalleryFilter(e.target.value)}
        >
          <option value="">All documents</option>
          {galleryGroups.map((g) => (
            <option value={g.source_id} key={g.source_id}>
              {g.source_title}
            </option>
          ))}
        </select>
        <button onClick={fetchGallery}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      {loadingGallery ? (
        <div className="evidenceEmpty">
          <StatusMark status="running" size={18} color="#F43E01" label="Loading figures…" strike={false} />
        </div>
      ) : !galleryGroups.length ? (
        <p className="card">No extracted images yet.</p>
      ) : (
        galleryGroups
          .filter((g) => !galleryFilter || galleryFilter === g.source_id)
          .map((g) => (
            <section key={g.source_id}>
              <h3>{g.source_title}</h3>
              <div className="gallery">
                {g.images.map((item, i) => (
                  <div className="card" key={item.parent_id}>
                    <button
                      className="photo"
                      onClick={() => onOpen(item, i)}
                    >
                      <AuthenticatedImage
                        src={item.image_url}
                        alt={"Expand figure " + (i + 1)}
                      />
                    </button>
                    <strong>
                      Figure {i + 1} · Page {item.page_number}
                    </strong>
                    <AiText text={item.caption || "No description available."} />
                    <button
                      onClick={() =>
                        ask(
                          "Explain the figure on page " +
                            item.page_number +
                            " of " +
                            g.source_title, g.source_id,
                        )
                      }
                    >
                      Ask about image
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))
      )}
    </section>
  );
}
