import { useEffect, useRef } from "react";
import { Trash2, X } from "lucide-react";

export function Dialog({
  label,
  close,
  children,
  wide = false,
  destructive = false,
  className = "",
  icon,
}: {
  label: string;
  close: () => void;
  children: React.ReactNode;
  wide?: boolean;
  destructive?: boolean;
  className?: string;
  icon?: React.ReactNode;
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
  const classes = [
    wide ? "wide" : destructive ? "confirmDelete" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={classes}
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
          {destructive ? (
            <span className="deleteIcon"><Trash2 aria-hidden="true" /></span>
          ) : icon ? (
            <span className="dialogIcon">{icon}</span>
          ) : null}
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
