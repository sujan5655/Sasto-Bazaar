"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Clock, Heart, LayoutDashboard, LogOut, MapPin, Package, Settings, UserRound } from "lucide-react";
import PrivateRouter from "../../../components/PrivateRouter";
import { useAuth } from "../../../hooks/useAuth";

const NAV = [
  { href: "/account", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/account/orders", label: "Orders", icon: Package },
  { href: "/account/profile", label: "Profile", icon: UserRound },
  { href: "/account/addresses", label: "Addresses", icon: MapPin },
  { href: "/account/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account/recently-viewed", label: "Recently viewed", icon: Clock },
  { href: "/account/settings", label: "Settings", icon: Settings },
];

function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const initial = (user?.first_name || user?.username || "?").charAt(0).toUpperCase();

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 lg:py-12">
      <div className="grid items-start gap-8 lg:grid-cols-[16rem_1fr]">
        <aside className="lg:sticky lg:top-28">
          <div className="hidden items-center gap-3 rounded-3xl bg-ink p-5 text-white lg:flex">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-marigold font-display text-xl font-extrabold text-ink">{initial}</span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{`${user?.first_name ?? ""} ${user?.last_name ?? ""}`.trim() || user?.username}</p>
              <p className="truncate text-xs text-white/60">{user?.email || `@${user?.username}`}</p>
            </div>
          </div>
          <nav aria-label="Account" className="-mx-5 flex gap-1 overflow-x-auto px-5 pb-1 lg:mx-0 lg:mt-3 lg:flex-col lg:overflow-visible lg:px-0">
            {NAV.map(({ href, label, icon: Icon, exact }) => {
              const active = exact ? pathname === href : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-semibold transition lg:rounded-2xl lg:py-3 ${
                    active ? "bg-marigold text-ink" : "bg-white hover:bg-ink-100 lg:bg-transparent"
                  }`}
                >
                  <Icon size={18} />
                  {label}
                </Link>
              );
            })}
            <button type="button" onClick={logout} className="flex shrink-0 items-center gap-2.5 rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-rhodo transition hover:bg-rhodo-100 lg:rounded-2xl lg:bg-transparent lg:py-3">
              <LogOut size={18} /> Logout
            </button>
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <PrivateRouter>
      <Shell>{children}</Shell>
    </PrivateRouter>
  );
}
