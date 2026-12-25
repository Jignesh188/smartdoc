"use client";

import { AlertCircleIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import SwipeToast from "@/components/rb/SwipeToast";

export interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone?: "accent" | "success" | "error";
}

interface ToastStackProps {
  toasts: ToastItem[];
  onClose: (id: number) => void;
}

/** Accessible toast notification stack for transient workspace feedback. */
export function ToastStack({ toasts, onClose }: ToastStackProps) {
  if (!toasts.length) return null;

  return (
    <div className="toastStack" aria-live="polite">
      {toasts.map((t) => (
        <SwipeToast
          key={t.id}
          inline
          title={t.title}
          description={t.description}
          duration={t.tone === "error" ? 5000 : 2800}
          background="#302B28"
          color="#FAFAF8"
          fuseColor={
            t.tone === "success"
              ? "#22c55e"
              : t.tone === "error"
                ? "#B3261E"
                : "#F43E01"
          }
          icon={
            t.tone === "success" ? (
              <HugeiconsIcon icon={Tick02Icon} size={18} strokeWidth={2.2} />
            ) : t.tone === "error" ? (
              <HugeiconsIcon icon={AlertCircleIcon} size={18} strokeWidth={2} />
            ) : undefined
          }
          closeButton
          pauseOnHover
          onClose={() => onClose(t.id)}
        />
      ))}
    </div>
  );
}
