"use client";

import Link from "next/link";
import { formatINR } from "@/src/lib/format";
import type { OrderStatus } from "@/src/lib/types";
import { StatusBadge } from "@/src/components/ui/Feedback";
import { Card } from "./PanelUI";

const STATUS_ORDER: OrderStatus[] = ["pending", "processing", "packed", "shipped", "out_for_delivery", "delivered", "cancelled"];

export function OrderPipeline({ counts, basePath }: { counts: Record<string, number>; basePath: string }) {
  return (
    <Card title="Orders by status">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {STATUS_ORDER.map((s) => (
          <Link key={s} href={`${basePath}?status=${s}`} className="rounded-xl bg-surface-2 p-3.5 transition hover:bg-surface-3">
            <p className="font-display text-2xl font-semibold">{counts[s] ?? 0}</p><div className="mt-1"><StatusBadge status={s} /></div>
          </Link>
        ))}
      </div>
    </Card>
  );
}

export const money = (n: number) => formatINR(n, true);
