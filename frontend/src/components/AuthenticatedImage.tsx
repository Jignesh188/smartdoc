import { useEffect, useState } from "react";
import StatusMark from "@/components/rb/StatusMark";
import { authFetch, getApiUrl } from "@/lib/auth";

export function AuthenticatedImage({
  src,
  alt,
  className = "",
  style,
}: {
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);
    setObjectUrl(null);

    if (
      !src.startsWith("/api/v1/sources/images/") &&
      !/^\/api\/v1\/sources\/src_[a-f0-9]+\/pages\/\d+\/preview$/.test(src)
    ) {
      setFailed(true);
      return;
    }
    const controller = new AbortController();
    authFetch(`${getApiUrl()}${src}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("Image fetch failed");
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src]);

  if (failed) {
    return (
      <div
        className="rounded-lg border px-3 py-4 text-xs text-center flex items-center justify-center gap-2"
        style={{
          borderColor: "var(--line)",
          color: "var(--muted)",
          background: "var(--paper)",
        }}
      >
        <StatusMark status="failed" size={15} errorColor="#B3261E" strike={false} />
        Image preview unavailable
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div
        className="rounded-lg border animate-pulse flex items-center justify-center gap-2 text-xs h-28"
        style={{
          borderColor: "var(--line)",
          color: "var(--muted)",
          background: "var(--paper)",
        }}
      >
        <StatusMark status="running" size={15} color="#F43E01" strike={false} />
        Loading preview…
      </div>
    );
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      width={800}
      height={600}
      loading="lazy"
      decoding="async"
      className={className}
      style={style}
    />
  );
}
