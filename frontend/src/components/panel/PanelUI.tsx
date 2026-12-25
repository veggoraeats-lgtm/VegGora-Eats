"use client";

import { cn } from "@/src/lib/cn";
import { formatCompact, formatINR } from "@/src/lib/format";
import type { Pagination as P, SalesPoint } from "@/src/lib/types";
import Pagination from "@/src/components/ui/Pagination";
import { EmptyState, Skeleton } from "@/src/components/ui/Feedback";

export function PageHeader({ title, text, actions }: { title: string; text?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>{text && <p className="mt-1 text-sm text-text-secondary">{text}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, action, children, className, pad = true }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn("rounded-[var(--radius-lg)] border border-border bg-surface", className)}>
      {(title || action) && <div className="flex items-center justify-between border-b border-border px-5 py-4"><h2 className="font-sans text-base font-bold tracking-normal">{title}</h2>{action}</div>}
      <div className={pad ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function StatCard({ icon, label, value, sub, tone = "green" }: { icon: React.ReactNode; label: string; value: string; sub?: string; tone?: "green" | "amber" | "blue" | "berry" }) {
  const tones = { green: "bg-primary-light text-primary", amber: "bg-warning-light text-warning", blue: "bg-info-light text-info", berry: "bg-berry-light text-berry" };
  return (
    <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-5">
      <div className="flex items-center justify-between"><p className="text-[13px] font-semibold text-text-secondary">{label}</p><span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", tones[tone])}>{icon}</span></div>
      <p className="mt-3 font-display text-3xl font-semibold">{value}</p>
      {sub && <p className="mt-1 text-xs text-text-muted">{sub}</p>}
    </div>
  );
}

export interface Column<T> { key: string; header: string; cell: (row: T) => React.ReactNode; className?: string; align?: "right" }

export function DataTable<T extends { _id?: string }>({ columns, rows, loading, empty, pagination, onPage, onRowClick, rowKey }: {
  columns: Column<T>[]; rows?: T[]; loading?: boolean; empty?: React.ReactNode; pagination?: P; onPage?: (p: number) => void;
  onRowClick?: (row: T) => void; rowKey?: (row: T, i: number) => string;
}) {
  return (
    <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border bg-surface-2/60 text-[12px] font-bold text-text-secondary">
            <tr>{columns.map((c) => <th key={c.key} scope="col" className={cn("whitespace-nowrap px-4 py-3", c.align === "right" && "text-right", c.className)}>{c.header}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading && !rows ? Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={columns.length} className="px-4 py-3"><Skeleton className="h-6" /></td></tr>) :
              rows?.map((r, i) => (
                <tr key={rowKey ? rowKey(r, i) : r._id ?? i} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cn("transition hover:bg-surface-2/50", onRowClick && "cursor-pointer", loading && "opacity-50")}>
                  {columns.map((c) => <td key={c.key} className={cn("px-4 py-3 align-middle", c.align === "right" && "text-right", c.className)}>{c.cell(r)}</td>)}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!loading && rows && !rows.length && (empty ?? <EmptyState title="Nothing here yet" />)}
      {pagination && pagination.totalPages > 1 && onPage && <div className="border-t border-border py-4"><Pagination pagination={pagination} onChange={onPage} /></div>}
    </div>
  );
}

/** Simple SVG area chart: no chart library needed. */
export function AreaChart({ data, height = 220, valueKey = "earnings", color = "var(--primary)" }: { data: SalesPoint[]; height?: number; valueKey?: "earnings" | "orders" | "commission"; color?: string }) {
  if (!data.length) return <div className="flex items-center justify-center text-sm text-text-muted" style={{ height }}>No sales in this period yet.</div>;
  const w = 600; const pad = { t: 12, r: 8, b: 26, l: 8 };
  const vals = data.map((d) => d[valueKey]);
  const max = Math.max(...vals, 1);
  const x = (i: number) => pad.l + (data.length === 1 ? (w - pad.l - pad.r) / 2 : (i / (data.length - 1)) * (w - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (height - pad.t - pad.b);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[valueKey]).toFixed(1)}`).join(" ");
  const area = `${line} L${x(data.length - 1)},${height - pad.b} L${x(0)},${height - pad.b} Z`;
  const ticks = [0, Math.floor((data.length - 1) / 2), data.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  return (
    <div>
      <svg viewBox={`0 0 ${w} ${height}`} className="w-full" role="img" aria-label="Sales chart">
        <defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity="0.28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={pad.l} x2={w - pad.r} y1={pad.t + f * (height - pad.t - pad.b)} y2={pad.t + f * (height - pad.t - pad.b)} stroke="var(--border)" strokeDasharray="3 4" />)}
        <path d={area} fill="url(#g)" /><path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {data.map((d, i) => <circle key={d.date} cx={x(i)} cy={y(d[valueKey])} r="3.5" fill="var(--surface)" stroke={color} strokeWidth="2"><title>{`${d.date}: ${valueKey === "orders" ? d.orders : formatINR(d[valueKey])}`}</title></circle>)}
        {ticks.map((i) => <text key={i} x={x(i)} y={height - 6} textAnchor={i === 0 ? "start" : i === data.length - 1 ? "end" : "middle"} fontSize="11" fill="var(--text-muted)">{new Date(data[i].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</text>)}
      </svg>
      <p className="mt-1 text-xs text-text-muted">Peak day: {valueKey === "orders" ? max : formatINR(max)} · Total {valueKey === "orders" ? formatCompact(vals.reduce((a, b) => a + b, 0)) : formatINR(vals.reduce((a, b) => a + b, 0))}</p>
    </div>
  );
}

export function BarList({ items, format = formatINR }: { items: { label: string; value: number; sub?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  if (!items.length) return <p className="py-6 text-center text-sm text-text-muted">No data yet.</p>;
  return (
    <ul className="space-y-3.5">
      {items.map((it) => (
        <li key={it.label}>
          <div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate font-semibold">{it.label}</span><span className="shrink-0 font-bold">{format(it.value)}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-primary" style={{ width: `${(it.value / max) * 100}%` }} /></div>
          {it.sub && <p className="mt-0.5 text-xs text-text-muted">{it.sub}</p>}
        </li>
      ))}
    </ul>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cn("flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition", value === t.value ? "bg-foreground text-white" : "bg-surface-2 text-text-secondary hover:bg-surface-3")}>
          {t.label}{t.count != null && <span className={cn("rounded-full px-1.5 text-[11px]", value === t.value ? "bg-white/20" : "bg-surface-3")}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
