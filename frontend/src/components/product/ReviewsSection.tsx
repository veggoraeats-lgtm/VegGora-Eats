"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { MessageSquareText } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/src/lib/api";
import { formatDate } from "@/src/lib/format";
import { catalog, reviews } from "@/src/lib/services";
import { useQuery } from "@/src/hooks/useQuery";
import { useAuthStore } from "@/src/store/authStore";
import Button from "@/src/components/ui/Button";
import { Field, Textarea, Input } from "@/src/components/ui/Field";
import { EmptyState, Skeleton } from "@/src/components/ui/Feedback";
import Pagination from "@/src/components/ui/Pagination";
import { RatingInput, Stars } from "@/src/components/ui/Visuals";

export default function ReviewsSection({ productId, onChanged }: { productId: string; onChanged?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const token = useAuthStore((s) => s.token);
  const [page, setPage] = useState(1);
  const { data, loading, refetch } = useQuery(() => catalog.reviews(productId, page), [productId, page]);
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const summary = data?.data.summary;
  const list = data?.data.reviews ?? [];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) return toast.error("Please choose a star rating.");
    setBusy(true);
    try {
      await reviews.create(productId, { rating, title: title.trim() || undefined, comment: comment.trim() || undefined });
      toast.success("Thanks for your review!");
      setOpen(false); setRating(0); setTitle(""); setComment("");
      setPage(1); await refetch(); onChanged?.();
    } catch (err) { toast.error(errorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <section id="reviews" aria-label="Customer reviews" className="scroll-mt-40">
      <div className="grid gap-10 lg:grid-cols-[320px_1fr]">
        <div>
          <h2 className="text-3xl font-semibold">Reviews</h2>
          {loading && !summary ? <Skeleton className="mt-5 h-40" /> : summary && summary.count > 0 ? (
            <div className="mt-5">
              <div className="flex items-end gap-3"><span className="font-display text-6xl font-semibold leading-none">{summary.average.toFixed(1)}</span><div className="pb-1"><Stars value={summary.average} size={18} /><p className="mt-1 text-sm text-text-secondary">{summary.count} {summary.count === 1 ? "review" : "reviews"}</p></div></div>
              <div className="mt-5 space-y-2">
                {[5, 4, 3, 2, 1].map((n) => {
                  const c = summary.breakdown[String(n)] ?? 0;
                  return (
                    <div key={n} className="flex items-center gap-3 text-xs">
                      <span className="w-6 font-semibold">{n}★</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-gold" style={{ width: `${summary.count ? (c / summary.count) * 100 : 0}%` }} /></div>
                      <span className="w-6 text-right text-text-muted">{c}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : <p className="mt-3 text-sm text-text-secondary">No reviews yet. Be the first to share your experience.</p>}
          <Button variant="outline" className="mt-6" onClick={() => (token ? setOpen((v) => !v) : router.push(`/login?next=${encodeURIComponent(pathname)}`))}>
            {token ? (open ? "Close form" : "Write a review") : "Sign in to review"}
          </Button>
        </div>

        <div>
          {open && (
            <form onSubmit={submit} className="anim-pop mb-8 space-y-4 rounded-[var(--radius-lg)] border border-border bg-surface p-6">
              <p className="text-sm text-text-secondary">Only customers who received this product can review it.</p>
              <Field label="Your rating"><RatingInput value={rating} onChange={setRating} /></Field>
              <Field label="Title (optional)"><Input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Sum it up in a few words" /></Field>
              <Field label="Your review (optional)"><Textarea value={comment} maxLength={2000} onChange={(e) => setComment(e.target.value)} placeholder="What did you like or dislike?" /></Field>
              <Button type="submit" loading={busy}>Submit review</Button>
            </form>
          )}
          {!list.length && !loading ? <EmptyState icon={<MessageSquareText className="h-7 w-7" />} title="No reviews yet" /> : (
            <ul className="divide-y divide-border">
              {list.map((r) => (
                <li key={r._id} className="py-6 first:pt-0">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-light font-bold text-primary">{(r.user?.name ?? "V").charAt(0).toUpperCase()}</span>
                    <div><p className="text-sm font-semibold">{r.user?.name ?? "Customer"}</p><p className="text-xs text-text-muted">Verified purchase · {formatDate(r.createdAt)}</p></div>
                    <Stars value={r.rating} className="ml-auto" />
                  </div>
                  {r.title && <p className="mt-3 font-semibold">{r.title}</p>}
                  {r.comment && <p className="mt-1 text-[15px] leading-relaxed text-text-secondary">{r.comment}</p>}
                  {r.vendorReply && (
                    <div className="mt-4 rounded-xl bg-surface-2 p-4 text-sm"><p className="mb-1 font-semibold text-primary">Reply from the seller</p><p className="text-text-secondary">{r.vendorReply.text}</p></div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <Pagination className="mt-8" pagination={data?.pagination} onChange={setPage} />
        </div>
      </div>
    </section>
  );
}
