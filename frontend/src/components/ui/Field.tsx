import { forwardRef } from "react";
import { cn } from "@/src/lib/cn";

export const inputClass =
  "w-full rounded-xl border border-border-strong bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-text-muted focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70";

export function Field({ label, hint, error, children, className }: {
  label?: string; hint?: string; error?: string | null; children: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("block", className)}>
      {label && <label className="mb-1.5 block text-[13px] font-semibold text-foreground">{label}</label>}
      {children}
      {error ? <p className="mt-1 text-xs text-error">{error}</p> : hint ? <p className="mt-1 text-xs text-text-muted">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...p }, ref) => <input ref={ref} className={cn(inputClass, className)} {...p} />
);
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, rows = 4, ...p }, ref) => <textarea ref={ref} rows={rows} className={cn(inputClass, "resize-y", className)} {...p} />
);
Textarea.displayName = "Textarea";

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...p }, ref) => (
    <select ref={ref} className={cn(inputClass, "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2214%22 height=%2214%22 fill=%22none%22 stroke=%22%237a8b80%22 stroke-width=%222%22><path d=%22m2 5 5 5 5-5%22/></svg>')] bg-[length:14px] bg-[right_0.9rem_center] bg-no-repeat pr-9", className)} {...p}>
      {children}
    </select>
  )
);
Select.displayName = "Select";

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2.5 text-sm", disabled && "opacity-50")}>
      <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        className={cn("relative h-6 w-11 rounded-full transition-colors", checked ? "bg-primary" : "bg-border-strong")}>
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </button>
      {label && <span className="font-medium">{label}</span>}
    </label>
  );
}
