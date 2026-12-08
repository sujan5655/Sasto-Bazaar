export const formatPrice = (value: number | string | null | undefined) => {
  const n = Number(value ?? 0);
  return `Rs. ${(Number.isFinite(n) ? n : 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

// The API returns either absolute URLs or paths relative to the Django host.
export const imageUrl = (src?: string | null): string => {
  if (!src) return "";
  if (/^https?:\/\//i.test(src)) return src;
  return `${process.env.NEXT_PUBLIC_DJANGO_BASE_URL ?? ""}${src}`;
};

export const formatNumber = (value: number | string | null | undefined) =>
  Number(value ?? 0).toLocaleString("en-IN");

/** Compact money for chart axes: 1.2k, 3.4L (lakh), 2.1Cr (crore). */
export const formatCompact = (value: number) => {
  const abs = Math.abs(value);
  if (abs >= 1e7) return `${+(value / 1e7).toFixed(1)}Cr`;
  if (abs >= 1e5) return `${+(value / 1e5).toFixed(1)}L`;
  if (abs >= 1e3) return `${+(value / 1e3).toFixed(1)}k`;
  return String(Math.round(value));
};

export const formatDate = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "—";

export const formatDateTime = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

/** "2 hours ago", "3 days ago" … falls back to a date after a week. */
export const timeAgo = (iso: string) => {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const units: [number, string][] = [
    [60, "minute"],
    [3600, "hour"],
    [86400, "day"],
  ];
  for (let i = units.length - 1; i >= 0; i--) {
    const [size, name] = units[i];
    if (seconds >= size) {
      const n = Math.floor(seconds / size);
      if (name === "day" && n > 7) return formatDate(iso);
      return `${n} ${name}${n > 1 ? "s" : ""} ago`;
    }
  }
  return formatDate(iso);
};

/** Convert an ISO timestamp to the value a <input type="datetime-local"> expects. */
export const toDateTimeLocal = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
