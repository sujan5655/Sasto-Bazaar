"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Boxes, ChevronsLeft, ExternalLink, LayoutDashboard, LogOut, Menu, MessageSquareText, Bot, Package, Shapes,
  ShoppingBag, Tag, Ticket, Users, Warehouse, X, type LucideIcon,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { api } from "../../utils/api";
import type { DashboardData } from "../../types";

interface NavItem { href: string; label: string; icon: LucideIcon; badge?: "pending_orders" | "pending_reviews" | "low_stock_count" }
const GROUPS: { title: string; items: NavItem[] }[] = [
  { title: "Overview", items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }] },
  { title: "Catalog", items: [
    { href: "/admin/products", label: "Products", icon: Package },
    { href: "/admin/categories", label: "Categories", icon: Shapes },
    { href: "/admin/brands", label: "Brands", icon: Tag },
  ] },
  { title: "Sales", items: [
    { href: "/admin/orders", label: "Orders", icon: ShoppingBag, badge: "pending_orders" },
    { href: "/admin/customers", label: "Customers", icon: Users },
    { href: "/admin/coupons", label: "Coupons", icon: Ticket },
    { href: "/admin/reviews", label: "Reviews", icon: MessageSquareText, badge: "pending_reviews" },
    { href: "/admin/assistant", label: "AI assistant", icon: Bot },
  ] },
  { title: "Stock", items: [{ href: "/admin/inventory", label: "Inventory", icon: Warehouse, badge: "low_stock_count" }] },
];

function titleFor(pathname: string) {
  const all = GROUPS.flatMap((g) => g.items);
  return all.filter((i) => (i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href))).sort((a, b) => b.href.length - a.href.length)[0]?.label ?? "Admin";
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [badges, setBadges] = useState<Partial<DashboardData>>({});

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    api.get<DashboardData>("/api/admin/dashboard/").then(setBadges).catch(() => {});
  }, [pathname]);

  const nav = (
    <nav aria-label="Admin" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {GROUPS.map((g) => (
        <div key={g.title}>
          {!collapsed && <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-white/40">{g.title}</p>}
          <ul className="space-y-1">
            {g.items.map(({ href, label, icon: Icon, badge }) => {
              const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
              const count = badge ? Number(badges[badge] ?? 0) : 0;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    title={collapsed ? label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active ? "bg-marigold text-ink" : "text-white/75 hover:bg-white/10 hover:text-white"} ${collapsed ? "justify-center" : ""}`}
                  >
                    <Icon size={18} className="shrink-0" />
                    {!collapsed && <span className="flex-1">{label}</span>}
                    {!collapsed && count > 0 && <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${active ? "bg-ink text-white" : "bg-rhodo text-white"}`}>{count}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <Link href="/admin" className="flex h-16 shrink-0 items-center gap-2.5 px-5 font-display text-lg font-bold text-white">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-marigold text-ink"><Boxes size={19} /></span>
      {!collapsed && <span>Sasto Bazaar <span className="text-xs font-medium text-white/50">Admin</span></span>}
    </Link>
  );

  return (
    <div className="min-h-screen bg-[#f6f7fb]">
      {/* desktop sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-30 hidden flex-col bg-ink transition-[width] duration-200 lg:flex ${collapsed ? "w-[4.5rem]" : "w-64"}`}>
        {brand}
        {nav}
        <button type="button" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className="m-3 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white/60 hover:bg-white/10 hover:text-white">
          <ChevronsLeft size={18} className={collapsed ? "rotate-180" : ""} />{!collapsed && "Collapse"}
        </button>
      </aside>

      {/* mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-ink/60" onClick={() => setOpen(false)} aria-hidden="true" />
          <aside className="relative flex h-full w-64 animate-fade-in flex-col bg-ink">
            {brand}
            {nav}
          </aside>
        </div>
      )}

      <div className={`transition-[padding] duration-200 ${collapsed ? "lg:pl-[4.5rem]" : "lg:pl-64"}`}>
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ink-100 bg-white/85 px-4 backdrop-blur-md sm:px-6">
          <button type="button" onClick={() => setOpen((o) => !o)} aria-label="Open menu" className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-ink-100 lg:hidden">
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-ink-500">Admin <span aria-hidden="true">/</span> <span className="font-semibold text-ink">{titleFor(pathname)}</span></p>
          </div>
          <Link href="/" target="_blank" className="hidden items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-ink-100 sm:inline-flex">
            <ExternalLink size={15} /> View store
          </Link>
          <div className="flex items-center gap-2 border-l border-ink-100 pl-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ink font-display text-sm font-bold text-marigold">{(user?.username ?? "?").charAt(0).toUpperCase()}</span>
            <span className="hidden text-sm font-semibold sm:block">{user?.username}</span>
            <button type="button" onClick={logout} aria-label="Log out" title="Log out" className="flex h-9 w-9 items-center justify-center rounded-xl text-ink-500 hover:bg-rhodo-100 hover:text-rhodo"><LogOut size={17} /></button>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
