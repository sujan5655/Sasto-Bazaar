import { BADGE_LABEL, type BadgeKind } from "../utils/product";

const STYLES: Record<BadgeKind, string> = {
  new: "bg-marigold text-ink",
  bestseller: "bg-rhodo text-white",
};

export default function ProductBadge({
  kind,
  className = "",
}: {
  kind: BadgeKind;
  className?: string;
}) {
  return (
    <span
      className={`pointer-events-none inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${STYLES[kind]} ${className}`}
    >
      {BADGE_LABEL[kind]}
    </span>
  );
}
