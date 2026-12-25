"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { humanize } from "@/src/lib/format";
import { Input } from "@/src/components/ui/Field";

/** Immutable deep set: setIn(obj, "a.b.c", 1). */
export function setIn<T extends object>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split(".");
  const cur = (obj as Record<string, unknown>)[head];
  return { ...obj, [head]: rest.length ? setIn((cur && typeof cur === "object" ? cur : {}) as object, rest.join("."), value) : value } as T;
}
export const getIn = (obj: unknown, path: string): unknown => path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);

/** Multi-select pill buttons. */
export function ChipSelect({ options, value, onChange, labels }: { options: readonly string[]; value: string[]; onChange: (v: string[]) => void; labels?: Record<string, string> }) {
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((v) => v !== o) : [...value, o]);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={value.includes(o)} onClick={() => toggle(o)}
          className={cn("rounded-full border px-4 py-2 text-[13px] font-semibold transition", value.includes(o) ? "border-primary bg-primary text-white" : "border-border-strong bg-surface hover:border-primary")}>{labels?.[o] ?? humanize(o)}</button>
      ))}
    </div>
  );
}

/** Type a value, press Enter to add. Used for pincodes and cuisines. */
export function TagInput({ value, onChange, placeholder, validate, max = 60 }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; validate?: (v: string) => boolean; max?: number }) {
  const [text, setText] = useState("");
  const add = () => {
    const parts = text.split(/[,\s]+/).map((p) => p.trim()).filter(Boolean).filter((p) => (validate ? validate(p) : true));
    if (parts.length) onChange([...new Set([...value, ...parts])].slice(0, max));
    setText("");
  };
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-2">
        {value.map((t) => <span key={t} className="flex items-center gap-1.5 rounded-full bg-primary-light px-3 py-1 text-[13px] font-semibold text-primary">{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((v) => v !== t))}><X className="h-3.5 w-3.5" /></button></span>)}
      </div>
      <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} onBlur={add} />
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-surface p-4 transition hover:border-primary/50">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--primary)]" />
      <span><span className="block text-sm font-bold">{label}</span>{hint && <span className="block text-[13px] text-text-secondary">{hint}</span>}</span>
    </label>
  );
}

export function Section({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="text-2xl font-semibold">{title}</h2>
      {text && <p className="mt-1 text-sm text-text-secondary">{text}</p>}
      <div className="mt-6 space-y-5">{children}</div>
    </div>
  );
}
export const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
