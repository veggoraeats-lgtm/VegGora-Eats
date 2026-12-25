"use client";

import { useRef } from "react";
import { cn } from "@/src/lib/cn";

/** Six separate boxes with auto-advance, backspace and paste support. */
export default function OtpInput({ value, onChange, disabled, autoFocus }: { value: string; onChange: (v: string) => void; disabled?: boolean; autoFocus?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(6, " ").split("");

  const set = (i: number, d: string) => {
    const next = digits.map((c, idx) => (idx === i ? d : c)).join("").replace(/ /g, "");
    onChange(next.slice(0, 6));
  };
  return (
    <div className="flex gap-2.5" role="group" aria-label="6-digit verification code" onPaste={(e) => {
      const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
      if (text) { e.preventDefault(); onChange(text); refs.current[Math.min(text.length, 5)]?.focus(); }
    }}>
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} value={d.trim()} disabled={disabled} autoFocus={autoFocus && i === 0}
          inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"} maxLength={1} aria-label={`Digit ${i + 1}`}
          onChange={(e) => { const c = e.target.value.replace(/\D/g, "").slice(-1); set(i, c); if (c && i < 5) refs.current[i + 1]?.focus(); }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !d.trim() && i > 0) { refs.current[i - 1]?.focus(); set(i - 1, ""); }
            if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
            if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
          }}
          className={cn("h-14 w-full min-w-0 rounded-xl border bg-surface text-center text-2xl font-bold outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10", d.trim() ? "border-primary" : "border-border-strong")} />
      ))}
    </div>
  );
}
