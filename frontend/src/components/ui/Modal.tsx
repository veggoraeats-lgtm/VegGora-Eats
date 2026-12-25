"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/src/lib/cn";

interface Props {
  open: boolean; onClose: () => void; title?: string; description?: string; children: React.ReactNode;
  footer?: React.ReactNode; size?: "sm" | "md" | "lg" | "xl"; side?: "center" | "right" | "left";
}
const widths = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" };

/** Dialog + side drawer in one component. Closes on Escape / backdrop click and locks page scroll. */
export default function Modal({ open, onClose, title, description, children, footer, size = "md", side = "center" }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const drawer = side !== "center";
  return createPortal(
    <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="anim-fade absolute inset-0 bg-[#0b1710]/55 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cn("absolute flex", drawer ? cn("inset-y-0", side === "right" ? "right-0" : "left-0") : "inset-0 items-center justify-center p-4")}>
        <div className={cn(
          "relative flex max-h-full w-full flex-col bg-surface shadow-[var(--shadow-pop)]",
          drawer ? cn("h-full sm:w-[440px]", side === "right" ? "anim-drawer-right" : "anim-drawer-left") : cn("anim-pop rounded-[var(--radius-xl)]", widths[size])
        )}>
          {(title || description) && (
            <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
              <div>
                {title && <h2 className="text-xl font-semibold">{title}</h2>}
                {description && <p className="mt-0.5 text-sm text-text-secondary">{description}</p>}
              </div>
              <button onClick={onClose} aria-label="Close" className="rounded-full p-2 text-text-secondary hover:bg-surface-2"><X className="h-5 w-5" /></button>
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-border px-6 py-4">{footer}</div>}
        </div>
      </div>
    </div>,
    document.body
  );
}
