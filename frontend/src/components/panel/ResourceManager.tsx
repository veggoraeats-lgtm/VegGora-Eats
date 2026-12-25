"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { resource } from "@/src/lib/services";
import type { Img } from "@/src/lib/types";
import { useQuery } from "@/src/hooks/useQuery";
import Button from "@/src/components/ui/Button";
import { ConfirmDialog } from "@/src/components/ui/Feedback";
import { Field, Input, Select, Switch, Textarea } from "@/src/components/ui/Field";
import Modal from "@/src/components/ui/Modal";
import ImageUploader from "./ImageUploader";
import { DataTable, PageHeader, type Column } from "./PanelUI";

type Row = Record<string, unknown> & { _id: string };
export interface FieldDef {
  name: string; label: string; type: "text" | "textarea" | "number" | "select" | "switch" | "image" | "images" | "date" | "url";
  options?: { value: string; label: string }[]; optionsFrom?: () => Promise<{ value: string; label: string }[]>;
  required?: boolean; hint?: string; full?: boolean; folder?: "categories" | "cms";
}
interface Props {
  title: string; text?: string; path: string; noun: string; fields: FieldDef[]; columns: Column<Row>[];
  defaults?: Record<string, unknown>; toForm?: (r: Row) => Record<string, unknown>; toApi?: (f: Record<string, unknown>) => Record<string, unknown>; embedded?: boolean;
}

export default function ResourceManager({ title, text, path, noun, fields, columns, defaults = {}, toForm, toApi, embedded }: Props) {
  const api = resource(path);
  const { data, loading, refetch } = useQuery(() => api.list(), [path]);
  const [open, setOpen] = useState<Row | "new" | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [options, setOptions] = useState<Record<string, { value: string; label: string }[]>>({});
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<Row | null>(null);

  useEffect(() => { fields.filter((f) => f.optionsFrom).forEach((f) => f.optionsFrom!().then((o) => setOptions((p) => ({ ...p, [f.name]: o }))).catch(() => {})); }, [fields]);
  const edit = (r: Row | "new") => { setForm(r === "new" ? { ...defaults } : toForm ? toForm(r) : { ...r }); setOpen(r); };
  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of fields) if (f.required && (form[f.name] === undefined || form[f.name] === "" || (Array.isArray(form[f.name]) && !(form[f.name] as unknown[]).length))) return toast.error(`${f.label} is required.`);
    const body: Record<string, unknown> = {};
    for (const f of fields) { const v = form[f.name]; if (v !== undefined && v !== "" && v !== null) body[f.name] = f.type === "number" ? Number(v) : v; }
    setBusy(true);
    try {
      const payload = toApi ? toApi(body) : body;
      if (open === "new") await api.create(payload); else await api.update((open as Row)._id, payload);
      toast.success(`${noun} saved`); setOpen(null); refetch();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  const cols: Column<Row>[] = [...columns, { key: "act", header: "", align: "right", cell: (r) => (
    <div className="flex justify-end gap-1"><button aria-label="Edit" onClick={() => edit(r)} className="rounded-full p-2 hover:bg-surface-2"><Pencil className="h-4 w-4" /></button><button aria-label="Delete" onClick={() => setDel(r)} className="rounded-full p-2 text-error hover:bg-error-light"><Trash2 className="h-4 w-4" /></button></div>) }];

  return (
    <>
      {embedded ? <div className="mb-4 flex justify-end"><Button size="sm" onClick={() => edit("new")}><Plus className="h-4 w-4" />Add {noun}</Button></div> : <PageHeader title={title} text={text} actions={<Button size="sm" onClick={() => edit("new")}><Plus className="h-4 w-4" />Add {noun}</Button>} />}
      <DataTable<Row> columns={cols} rows={data?.items as Row[] | undefined} loading={loading} empty={<p className="py-12 text-center text-sm text-text-muted">No {noun}s yet.</p>} />

      <Modal open={!!open} onClose={() => setOpen(null)} title={open === "new" ? `Add ${noun}` : `Edit ${noun}`} size="lg" footer={<><Button variant="ghost" onClick={() => setOpen(null)}>Cancel</Button><Button type="submit" form="rm-form" loading={busy}>Save</Button></>}>
        <form id="rm-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          {fields.map((f) => {
            const v = form[f.name];
            const wide = f.full || ["textarea", "image", "images"].includes(f.type) ? "sm:col-span-2" : "";
            if (f.type === "switch") return <div key={f.name} className={wide}><Switch checked={v !== false && !!v} onChange={(x) => set(f.name, x)} label={f.label} /></div>;
            if (f.type === "image") return <ImageUploader key={f.name} className={wide} label={f.label} max={1} folder={f.folder ?? "cms"} value={v ? [v as Img] : []} onChange={(x) => set(f.name, x[0])} />;
            if (f.type === "images") return <ImageUploader key={f.name} className={wide} label={f.label} max={6} folder={f.folder ?? "cms"} value={(v as Img[]) ?? []} onChange={(x) => set(f.name, x)} />;
            return (
              <Field key={f.name} label={f.label + (f.required ? " *" : "")} hint={f.hint} className={wide}>
                {f.type === "textarea" ? <Textarea rows={3} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                  : f.type === "select" ? <Select value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)}><option value="">Select</option>{(f.options ?? options[f.name] ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
                  : <Input type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"} step="any" value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />}
              </Field>
            );
          })}
        </form>
      </Modal>
      <ConfirmDialog open={!!del} danger title={`Delete this ${noun}?`} message="This cannot be undone." confirmLabel="Delete" onClose={() => setDel(null)}
        onConfirm={async () => { if (!del) return; try { await api.remove(del._id); toast.success("Deleted"); refetch(); } catch (e) { toast.error(errorMessage(e)); } setDel(null); }} />
    </>
  );
}
