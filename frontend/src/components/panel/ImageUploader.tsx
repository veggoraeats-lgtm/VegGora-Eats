"use client";

import { useRef, useState } from "react";
import { FileText, ImagePlus, Link2, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/src/lib/cn";
import { errorMessage, uploadImages } from "@/src/lib/api";
import type { Img } from "@/src/lib/types";
import Button from "@/src/components/ui/Button";
import { Input } from "@/src/components/ui/Field";
import { SmartImage } from "@/src/components/ui/Visuals";

type Folder = "products" | "stores" | "categories" | "cms" | "reviews" | "documents";

/** Pick files to upload, or paste an image link. Works even before Cloudinary is configured (paste a URL). */
export default function ImageUploader({ value, onChange, max = 5, folder = "products", label, className }: {
  value: Img[]; onChange: (v: Img[]) => void; max?: number; folder?: Folder; label?: string; className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [showUrl, setShowUrl] = useState(false);
  const room = max - value.length;

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, room);
    setBusy(true);
    try { onChange([...value, ...(await uploadImages(list, folder))]); }
    catch (e) { toast.error(`${errorMessage(e)} You can paste an image link instead.`); setShowUrl(true); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  const addUrl = () => {
    try { new URL(url); } catch { return toast.error("Enter a valid image link (https://...)."); }
    onChange([...value, { url: url.trim(), public_id: "" }]); setUrl("");
  };

  return (
    <div className={className}>
      {label && <p className="mb-1.5 text-[13px] font-semibold">{label}</p>}
      <div className="flex flex-wrap gap-3">
        {value.map((img, i) => (
          <div key={img.url + i} className="group relative h-24 w-24 overflow-hidden rounded-xl border border-border bg-surface-2">
            <SmartImage src={img.url} alt={`Image ${i + 1}`} className="h-full w-full object-cover" />
            {i === 0 && max > 1 && <span className="absolute bottom-1 left-1 rounded bg-foreground/80 px-1.5 py-0.5 text-[10px] font-bold text-white">Cover</span>}
            <button type="button" onClick={() => onChange(value.filter((_, idx) => idx !== i))} aria-label="Remove image" className="absolute right-1 top-1 rounded-full bg-white/90 p-1 opacity-0 shadow transition group-hover:opacity-100"><X className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        {room > 0 && (
          <button type="button" onClick={() => input.current?.click()} disabled={busy}
            className={cn("flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border-strong text-xs font-semibold text-text-secondary transition hover:border-primary hover:text-primary", busy && "opacity-60")}>
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}{busy ? "Uploading" : "Upload"}
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" multiple={max > 1} hidden onChange={(e) => upload(e.target.files)} />
      {room > 0 && (
        <div className="mt-2.5">
          {showUrl ? (
            <div className="flex max-w-md gap-2"><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/photo.jpg" aria-label="Image link" /><Button type="button" size="sm" variant="secondary" className="h-11 shrink-0" onClick={addUrl}>Add</Button></div>
          ) : <button type="button" onClick={() => setShowUrl(true)} className="flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"><Link2 className="h-3.5 w-3.5" />Paste an image link instead</button>}
        </div>
      )}
    </div>
  );
}

/** A single document (certificate, licence). PDF or image. */
export function DocUploader({ label, value, onChange }: { label: string; value?: { url: string; public_id?: string; name?: string } | null; onChange: (v: { url: string; public_id?: string; name?: string } | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  const pick = async (files: FileList | null) => {
    if (!files?.[0]) return;
    setBusy(true);
    try { const [d] = await uploadImages([files[0]], "documents"); onChange({ ...d, name: files[0].name }); }
    catch (e) { toast.error(`${errorMessage(e)} You can paste a link instead.`); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-semibold">{label}</p>
      {value?.url ? (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 px-4 py-3">
          <FileText className="h-5 w-5 text-primary" />
          <a href={value.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm font-semibold hover:text-primary">{value.name || "View document"}</a>
          <button type="button" onClick={() => onChange(null)} aria-label="Remove document" className="rounded-full p-1.5 hover:bg-surface-3"><X className="h-4 w-4" /></button>
        </div>
      ) : (
        <div className="space-y-2">
          <Button type="button" variant="outline" size="sm" loading={busy} onClick={() => input.current?.click()}><FileText className="h-4 w-4" />Upload PDF or photo</Button>
          <div className="flex max-w-md gap-2"><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="or paste a link" aria-label={`${label} link`} className="h-9 text-xs" /><Button type="button" size="sm" variant="ghost" onClick={() => { if (url.trim()) { onChange({ url: url.trim(), name: "Document" }); setUrl(""); } }}>Add</Button></div>
        </div>
      )}
      <input ref={input} type="file" accept="image/*,application/pdf" hidden onChange={(e) => pick(e.target.files)} />
    </div>
  );
}
