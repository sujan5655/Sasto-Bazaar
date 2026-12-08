"use client";

import { useState } from "react";
import { Star } from "lucide-react";

interface StarRatingProps {
  value: number;
  size?: number;
  className?: string;
  /** Hide the numeric label. */
  hideValue?: boolean;
}

/** Read-only stars; supports fractional values (4.3 fills 30% of the fifth star). */
export function StarRating({ value, size = 16, className = "", hideValue = true }: StarRatingProps) {
  const v = Math.max(0, Math.min(5, value));
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} role="img" aria-label={`${v.toFixed(1)} out of 5 stars`}>
      <span className="relative inline-flex">
        <span className="flex text-ink-200">
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} size={size} fill="currentColor" strokeWidth={0} />
          ))}
        </span>
        <span className="absolute inset-y-0 left-0 flex overflow-hidden text-marigold" style={{ width: `${(v / 5) * 100}%` }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} size={size} fill="currentColor" strokeWidth={0} className="shrink-0" />
          ))}
        </span>
      </span>
      {!hideValue && <span className="text-sm font-semibold">{v.toFixed(1)}</span>}
    </span>
  );
}

interface StarInputProps {
  value: number;
  onChange: (value: number) => void;
  size?: number;
  disabled?: boolean;
}

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

/** Interactive 1–5 star picker (radio group, keyboard accessible). */
export function StarInput({ value, onChange, size = 30, disabled = false }: StarInputProps) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-3">
      <div role="radiogroup" aria-label="Your rating" className="flex" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            disabled={disabled}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n)}
            className="rounded-md p-0.5 transition hover:scale-110 disabled:cursor-not-allowed"
          >
            <Star
              size={size}
              strokeWidth={1.5}
              className={n <= shown ? "fill-marigold text-marigold" : "fill-transparent text-ink-300"}
            />
          </button>
        ))}
      </div>
      <span className="min-w-20 text-sm font-semibold text-ink-500" aria-live="polite">
        {LABELS[shown] ?? ""}
      </span>
    </div>
  );
}
