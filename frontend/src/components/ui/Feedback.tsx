"use client";

import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import { cn } from "@/src/lib/cn";
import { humanize } from "@/src/lib/format";
import Button from "./Button";
import Modal from "./Modal";

export const Skeleton = ({ className }: { className?: string }) => <div className={cn("skeleton", className)} />;

export const Spinner = ({ className }: { className?: string }) => <Loader2 className={cn("h-5 w-5 animate-spin text-primary", className)} />;

export function PageLoader({ label = "Loading" }: { label?: string }) {
  return <div className="flex min-h-[40vh] items-center justify-center gap-3 text-sm text-text-secondary"><Spinner /> {label}...</div>;
}

export function EmptyState({ icon, title, text, action }: { icon?: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-surface-2 text-primary">{icon ?? <Inbox className="h-7 w-7" />}</div>
      <h3 className="text-xl font-semibold">{title}</h3>
      {text && <p className="mt-1.5 max-w-sm text-sm text-text-secondary">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-error-light text-error"><AlertTriangle className="h-6 w-6" /></div>
      <p className="max-w-md text-sm text-text-secondary">{message}</p>
      {onRetry && <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

const tones: Record<string, string> = {
  green: "bg-success-light text-success", amber: "bg-warning-light text-warning", red: "bg-error-light text-error",
  blue: "bg-info-light text-info", gray: "bg-surface-2 text-text-secondary", berry: "bg-berry-light text-berry", lime: "bg-accent/60 text-accent-ink",
};
export function Badge({ tone = "gray", children, className }: { tone?: keyof typeof tones; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold", tones[tone], className)}>{children}</span>;
}

const statusTone: Record<string, keyof typeof tones> = {
  pending: "amber", processing: "blue", packed: "blue", shipped: "blue", out_for_delivery: "blue", delivered: "green",
  cancelled: "red", rto_initiated: "amber", rto_in_transit: "amber", rto_delivered: "gray",
  paid: "green", failed: "red", refunded: "gray", partially_refunded: "amber",
  approved: "green", rejected: "red", suspended: "red", active: "green", blocked: "red",
  processed: "green", published: "green", hidden: "gray", COD: "gray", ONLINE: "blue",
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={statusTone[status] ?? "gray"}>{humanize(status)}</Badge>;

export function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", danger, loading, onConfirm, onClose }: {
  open: boolean; title: string; message: string; confirmLabel?: string; danger?: boolean; loading?: boolean; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <p className="text-sm text-text-secondary">{message}</p>
    </Modal>
  );
}
