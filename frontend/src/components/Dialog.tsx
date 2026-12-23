import { useEffect, useRef } from "react";
import { Trash2, X } from "lucide-react";

export function Dialog({
  label,
  close,
  children,
  wide = false,
  destructive = false,
}: {
  label: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
  destructive?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.open) el.showModal();
    return () => {
      if (el.open) el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={wide ? "wide" : destructive ? "confirmDelete" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <header className="row">
          {destructive && <span className="deleteIcon"><Trash2 aria-hidden="true" /></span>}
          <h3>{label}</h3>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
