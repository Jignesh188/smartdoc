import { useEffect, useRef, useState, type ReactNode } from "react";
import { MoveHorizontal } from "lucide-react";

export function ScrollableTable({ children }: { children?: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const box = viewport.current;
    if (!box) return;
    const measure = () => setWide(box.scrollWidth > box.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="tableFrame">
      {wide && <div className="tableHint"><MoveHorizontal size={15} aria-hidden /> Scroll for more columns</div>}
      <div className="tableViewport" ref={viewport} role="region" aria-label="Data table" tabIndex={0}>
        <table>{children}</table>
      </div>
    </div>
  );
}
