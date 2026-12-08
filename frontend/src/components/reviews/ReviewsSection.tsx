"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { BadgeCheck, Clock, LoaderCircle, MessageSquareText, Pencil, Trash2 } from "lucide-react";
import { StarInput, StarRating } from "../ui/StarRating";
import StatusBadge from "../ui/StatusBadge";
import ConfirmDialog from "../ui/ConfirmDialog";
import FormField, { inputClass, inputErrorClass, outlineButton, primaryButton } from "../ui/FormField";
import { EmptyState } from "../ui/States";
import { Skeleton } from "../Skeletons";
import { useToast } from "../../hooks/useToast";
import { useAuth } from "../../hooks/useAuth";
import { api, ApiError } from "../../utils/api";
import { timeAgo } from "../../utils/format";
import { REVIEW_STATUS } from "../../utils/status";
import type { Review, ReviewList } from "../../types";

type Sort = "newest" | "highest" | "lowest";

function ReviewCard({ review, mine, onEdit, onDelete }: { review: Review; mine?: boolean; onEdit?: () => void; onDelete?: () => void }) {
  return (
    <article className={`rounded-3xl p-5 sm:p-6 ${mine ? "border border-marigold bg-marigold-100/40" : "bg-white"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <StarRating value={review.rating} size={16} />
          {review.title && <h3 className="mt-2 font-sans text-base font-bold tracking-normal">{review.title}</h3>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mine && <StatusBadge meta={REVIEW_STATUS[review.status]} />}
          {review.is_verified_purchase && (
            <span className="inline-flex items-center gap-1 rounded-full bg-leaf-100 px-2.5 py-1 text-xs font-semibold text-leaf"><BadgeCheck size={14} /> Verified purchase</span>
          )}
        </div>
      </div>
      {review.comment && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink-700">{review.comment}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-500">
        <span>{mine ? "You" : review.user_name} · {timeAgo(review.created_at)}</span>
        {mine && (
          <span className="flex gap-1">
            <button type="button" onClick={onEdit} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-semibold hover:bg-white"><Pencil size={13} /> Edit</button>
            <button type="button" onClick={onDelete} className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-semibold text-rhodo hover:bg-rhodo-100"><Trash2 size={13} /> Delete</button>
          </span>
        )}
      </div>
      {mine && review.status === "pending" && (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-amber-ink"><Clock size={13} /> Your review will appear publicly after it is approved.</p>
      )}
      {mine && review.status === "rejected" && <p className="mt-3 text-xs font-medium text-rhodo">This review was not approved. You can edit and resubmit it.</p>}
    </article>
  );
}

function ReviewForm({ productId, existing, onDone, onCancel }: { productId: number; existing?: Review | null; onDone: () => void; onCancel?: () => void }) {
  const toast = useToast();
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [comment, setComment] = useState(existing?.comment ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found: Record<string, string> = {};
    if (rating < 1) found.rating = "Choose a star rating.";
    if (comment.trim().length > 0 && comment.trim().length < 10) found.comment = "Write at least 10 characters, or leave the review text empty.";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const body = { rating, title: title.trim(), comment: comment.trim() };
      if (existing) await api.patch(`/api/reviews/${existing.id}/`, body);
      else await api.post(`/api/products/${productId}/reviews/`, body);
      toast.success(existing ? "Review updated" : "Thanks! Your review was submitted for approval");
      onDone();
    } catch (err) {
      toast.error((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-3xl bg-white p-5 sm:p-6" aria-label={existing ? "Edit your review" : "Write a review"}>
      <h3 className="font-sans text-lg font-bold tracking-normal">{existing ? "Edit your review" : "Write a review"}</h3>
      <div>
        <StarInput value={rating} onChange={(v) => { setRating(v); setErrors((x) => ({ ...x, rating: "" })); }} disabled={busy} />
        {errors.rating && <p role="alert" className="mt-1 text-xs font-medium text-rhodo">{errors.rating}</p>}
      </div>
      <FormField id="rv-title" label="Headline (optional)">
        <input id="rv-title" className={inputClass} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Sum it up in a few words" />
      </FormField>
      <FormField id="rv-comment" label="Your review (optional)" error={errors.comment}>
        <textarea id="rv-comment" rows={4} maxLength={2000} className={`${inputClass} ${errors.comment ? inputErrorClass : ""}`} value={comment} onChange={(e) => { setComment(e.target.value); setErrors((x) => ({ ...x, comment: "" })); }} placeholder="What did you like or dislike?" aria-describedby="rv-comment-error" />
      </FormField>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={busy} className={primaryButton}>{busy && <LoaderCircle size={16} className="animate-spin" />}{existing ? "Save changes" : "Submit review"}</button>
        {onCancel && <button type="button" onClick={onCancel} disabled={busy} className={outlineButton}>Cancel</button>}
      </div>
    </form>
  );
}

export default function ReviewsSection({ productId, onChanged }: { productId: number; onChanged?: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<ReviewList | null>(null);
  const [extra, setExtra] = useState<Review[]>([]);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<Sort>("newest");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const d = await api.get<ReviewList>(`/api/products/${productId}/reviews/`, { sort: sort === "newest" ? undefined : sort });
      setData(d); setExtra([]); setPage(1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [productId, sort]);

  // reload on sign-in/out too, since my_review and can_review depend on who is looking
  useEffect(() => { load(); }, [load, user?.id]);

  const loadMore = async () => {
    setBusy(true);
    try {
      const next = page + 1;
      const d = await api.get<ReviewList>(`/api/products/${productId}/reviews/`, { sort: sort === "newest" ? undefined : sort, page: next });
      setExtra((x) => [...x, ...d.results]);
      setPage(next);
      setData((cur) => (cur ? { ...cur, has_more: d.has_more } : cur));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!data?.my_review) return;
    setBusy(true);
    try {
      await api.del(`/api/reviews/${data.my_review.id}/`);
      toast.success("Review deleted");
      setDeleting(false);
      await load(); onChanged?.();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const done = async () => { setEditing(false); await load(); onChanged?.(); };

  return (
    <section id="reviews" className="mt-16 border-t border-ink-200 pt-12" aria-labelledby="reviews-h">
      <h2 id="reviews-h" className="text-3xl font-extrabold">Customer reviews</h2>

      {loading ? (
        <div className="mt-6 space-y-4" aria-busy="true"><Skeleton className="h-40 rounded-3xl" /><Skeleton className="h-28 rounded-3xl" /></div>
      ) : error || !data ? (
        <p role="alert" className="mt-6 text-sm text-rhodo">{error} <button onClick={load} className="font-semibold underline">Retry</button></p>
      ) : (
        <div className="mt-6 grid items-start gap-8 lg:grid-cols-[20rem_1fr]">
          <div className="space-y-6 lg:sticky lg:top-28">
            <div className="rounded-3xl bg-white p-6">
              <div className="flex items-end gap-3">
                <p className="font-display text-5xl font-extrabold leading-none">{data.summary.count ? data.summary.average.toFixed(1) : "–"}</p>
                <div className="pb-1">
                  <StarRating value={data.summary.average} size={18} />
                  <p className="mt-1 text-sm text-ink-500">{data.summary.count} {data.summary.count === 1 ? "review" : "reviews"}</p>
                </div>
              </div>
              <ul className="mt-5 space-y-2" aria-label="Rating distribution">
                {([5, 4, 3, 2, 1] as const).map((n) => {
                  const c = data.summary.distribution[String(n) as "1"];
                  const pct = data.summary.count ? (c / data.summary.count) * 100 : 0;
                  return (
                    <li key={n} className="flex items-center gap-3 text-sm">
                      <span className="w-12 shrink-0 text-ink-500">{n} star</span>
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink-100" role="img" aria-label={`${c} reviews, ${Math.round(pct)} percent`}>
                        <span className="block h-full rounded-full bg-marigold transition-all duration-700" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="w-6 shrink-0 text-right tabular-nums text-ink-500">{c}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {!user ? (
              <div className="rounded-3xl bg-ink p-6 text-white">
                <p className="font-semibold">Share your experience</p>
                <p className="mt-1 text-sm text-white/70">Log in to write a review.</p>
                <Link href={`/login?next=${encodeURIComponent(`/product/${productId}`)}`} className="mt-4 inline-flex h-11 items-center rounded-full bg-marigold px-6 text-sm font-semibold text-ink hover:bg-marigold-600">Log in</Link>
              </div>
            ) : data.can_review && !editing ? (
              <ReviewForm productId={productId} onDone={done} />
            ) : null}
          </div>

          <div className="space-y-4">
            {data.my_review && (editing ? (
              <ReviewForm productId={productId} existing={data.my_review} onDone={done} onCancel={() => setEditing(false)} />
            ) : (
              <ReviewCard review={data.my_review} mine onEdit={() => setEditing(true)} onDelete={() => setDeleting(true)} />
            ))}

            {data.results.length > 0 && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <p className="text-sm text-ink-500">{data.summary.count} {data.summary.count === 1 ? "review" : "reviews"}</p>
                <label className="flex items-center gap-2 text-sm text-ink-500">
                  Sort
                  <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-10 rounded-full border border-ink-200 bg-white px-4 font-semibold text-ink outline-none focus:border-ink">
                    <option value="newest">Newest</option>
                    <option value="highest">Highest rated</option>
                    <option value="lowest">Lowest rated</option>
                  </select>
                </label>
              </div>
            )}
            {[...data.results, ...extra].filter((r) => r.id !== data.my_review?.id).map((r) => <ReviewCard key={r.id} review={r} />)}

            {data.results.length === 0 && !data.my_review && (
              <EmptyState icon={MessageSquareText} title="No reviews yet" description="Be the first to review this product." className="rounded-3xl bg-white" />
            )}
            {data.has_more && (
              <button type="button" onClick={loadMore} disabled={busy} className={`${outlineButton} w-full`}>{busy && <LoaderCircle size={16} className="animate-spin" />} Load more reviews</button>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog open={deleting} tone="danger" title="Delete your review?" description="This permanently removes your review and rating from this product." confirmLabel="Delete review" loading={busy} onConfirm={remove} onCancel={() => setDeleting(false)} />
    </section>
  );
}
