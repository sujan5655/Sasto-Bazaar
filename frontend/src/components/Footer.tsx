import Link from "next/link";
import { ShoppingBag } from "lucide-react";

export default function Footer() {
  return (
    <footer className="mt-20 bg-ink text-white/80">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-xs">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-display text-xl font-bold text-white"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-marigold text-ink">
              <ShoppingBag size={19} />
            </span>
            Sasto Bazaar
          </Link>
          <p className="mt-3 text-sm leading-relaxed text-white/60">
            Everyday things, picked with care and delivered to your door.
          </p>
        </div>

        <nav aria-label="Footer" className="flex gap-12 text-sm">
          <ul className="space-y-2.5">
            <li>
              <Link href="/" className="hover:text-white">
                Shop
              </Link>
            </li>
            <li>
              <Link href="/cart" className="hover:text-white">
                Cart
              </Link>
            </li>
          </ul>
          <ul className="space-y-2.5">
            <li>
              <Link href="/login" className="hover:text-white">
                Log in
              </Link>
            </li>
            <li>
              <Link href="/signup" className="hover:text-white">
                Create account
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-white/50">
        © 2026 Sasto Bazaar. A portfolio project.
      </div>
    </footer>
  );
}
