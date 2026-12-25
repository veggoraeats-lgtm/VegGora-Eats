"use client";

import { useState } from "react";
import { Tag, X } from "lucide-react";
import Button from "@/src/components/ui/Button";
import { Input } from "@/src/components/ui/Field";

export default function CouponBox({ applied, error, onApply, onRemove, disabled }: {
  applied: string; error?: string | null; onApply: (code: string) => void; onRemove: () => void; disabled?: boolean;
}) {
  const [code, setCode] = useState("");
  if (applied && !error) {
    return (
      <div className="flex items-center justify-between rounded-xl bg-success-light px-4 py-3 text-sm">
        <span className="flex items-center gap-2 font-semibold text-success"><Tag className="h-4 w-4" />{applied} applied</span>
        <button onClick={onRemove} aria-label="Remove coupon" className="rounded-full p-1 text-success hover:bg-white/60"><X className="h-4 w-4" /></button>
      </div>
    );
  }
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); if (code.trim()) { onApply(code.trim().toUpperCase()); setCode(""); } }} className="flex gap-2">
        <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Coupon code" aria-label="Coupon code" disabled={disabled} />
        <Button type="submit" variant="outline" disabled={disabled || !code.trim()}>Apply</Button>
      </form>
      {error && <p className="mt-1.5 text-xs text-error">{error}</p>}
    </div>
  );
}
