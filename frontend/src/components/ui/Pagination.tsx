import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/src/lib/cn";
import type { Pagination as P } from "@/src/lib/types";

export default function Pagination({ pagination, onChange, className }: { pagination?: P; onChange: (page: number) => void; className?: string }) {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages } = pagination;
  const pages: (number | "...")[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) pages.push(i);
    else if (pages[pages.length - 1] !== "...") pages.push("...");
  }
  const btn = "flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-sm font-semibold transition";
  return (
    <nav aria-label="Pagination" className={cn("flex items-center justify-center gap-1.5", className)}>
      <button disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page" className={cn(btn, "border border-border-strong hover:border-primary disabled:opacity-40")}><ChevronLeft className="h-4 w-4" /></button>
      {pages.map((p, i) => p === "..." ? <span key={`d${i}`} className="px-1 text-text-muted">…</span> : (
        <button key={p} onClick={() => onChange(p)} aria-current={p === page ? "page" : undefined}
          className={cn(btn, p === page ? "bg-primary text-white" : "hover:bg-surface-2")}>{p}</button>
      ))}
      <button disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="Next page" className={cn(btn, "border border-border-strong hover:border-primary disabled:opacity-40")}><ChevronRight className="h-4 w-4" /></button>
    </nav>
  );
}
