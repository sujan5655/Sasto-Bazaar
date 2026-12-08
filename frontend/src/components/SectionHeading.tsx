import Link from "next/link";
import type { ReactNode } from "react";

interface SectionHeadingProps {
  title: string;
  description?: string;
  action?: { href: string; label: string };
  children?: ReactNode;
}

export default function SectionHeading({
  title,
  description,
  action,
  children,
}: SectionHeadingProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 sm:mb-8">
      <div>
        <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
        {description && <p className="mt-1 text-ink-500">{description}</p>}
      </div>
      {action && (
        <Link
          href={action.href}
          className="text-sm font-semibold underline decoration-marigold decoration-2 underline-offset-4 hover:decoration-ink"
        >
          {action.label}
        </Link>
      )}
      {children}
    </div>
  );
}
