"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useCart } from "../hooks/useCart";
import { useToast } from "../hooks/useToast";
import { LayoutDashboard, Menu, Search, ShoppingBag, ShoppingCart, UserRound, X } from "lucide-react";
import { getAccessToken } from "../utils/auth";
import { useAuth } from "../hooks/useAuth";

function Navbar() {
  const { cartItems } = useCart();
  const { user, isAdmin, logout } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();

  // Calculate total quantity in cart
  const cartCount = cartItems.reduce(
    (total, item) => total + (item._quantity ?? item.quantity ?? 0),
    0,
  );

  // localStorage only exists in the browser, so read it after mount
  // and re-check whenever the route or cart changes.
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    setIsLoggedIn(!!getAccessToken());
  }, [pathname, cartItems]);

  // Close the mobile menu after navigating
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const handleLogout = () => {
    setIsLoggedIn(false);
    setMenuOpen(false);
    toast.info("You have been logged out");
    logout();
  };

  const handleSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = query.trim();
    setMenuOpen(false);
    router.push(q ? `/?q=${encodeURIComponent(q)}#products` : "/#products");
  };

  const searchField = (
    <form onSubmit={handleSearch} role="search" className="relative w-full">
      <Search
        size={18}
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-500"
      />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search products"
        aria-label="Search products"
        className="h-11 w-full rounded-full border border-ink-200 bg-white pl-11 pr-4 text-sm outline-none transition placeholder:text-ink-500 focus:border-ink focus:ring-2 focus:ring-marigold/60"
      />
    </form>
  );

  const linkClass = "text-sm font-semibold text-ink hover:text-ink-700";

  return (
    <>
      <div className="bg-ink px-4 py-2 text-center text-xs font-medium text-white/90">
        Free delivery on orders above{" "}
        <span className="text-marigold">Rs. 5,000</span>
      </div>

      <header className="sticky top-0 z-40 border-b border-ink-100 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-[4.5rem] max-w-6xl items-center gap-4 px-5">
          {/* Logo */}
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 font-display text-xl font-bold tracking-tight"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-marigold">
              <ShoppingBag size={19} />
            </span>
            Sasto Bazaar
          </Link>

          {/* Search (desktop) */}
          <div className="mx-auto hidden max-w-md flex-1 md:block">
            {searchField}
          </div>

          {/* Navigation links */}
          <div className="ml-auto flex items-center gap-3 md:ml-0 md:gap-5">
            <div className="hidden items-center gap-5 md:flex">
              {!isLoggedIn ? (
                <>
                  <Link href="/login" className={linkClass}>
                    Login
                  </Link>
                  <Link
                    href="/signup"
                    className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink-700"
                  >
                    Signup
                  </Link>
                </>
              ) : (
                <>
                  {isAdmin && (
                    <Link href="/admin" className={`${linkClass} inline-flex items-center gap-1.5`}>
                      <LayoutDashboard size={16} />
                      Admin
                    </Link>
                  )}
                  <Link href="/account" className={`${linkClass} inline-flex items-center gap-1.5`}>
                    <UserRound size={16} />
                    {user?.first_name || user?.username || "Account"}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className={`${linkClass} hover:text-rhodo`}
                  >
                    Logout
                  </button>
                </>
              )}
            </div>

            {/* Cart */}
            <Link
              href="/cart"
              aria-label={`Cart${isLoggedIn && cartCount > 0 ? `, ${cartCount} items` : ""}`}
              className="relative flex h-11 items-center gap-2 rounded-full bg-marigold px-4 text-sm font-semibold text-ink transition hover:bg-marigold-600"
            >
              <ShoppingCart size={19} />
              <span className="hidden sm:inline">Cart</span>
              {isLoggedIn && cartCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-xs font-bold text-white">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-ink-100 md:hidden"
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div
            id="mobile-menu"
            className="border-t border-ink-100 bg-paper px-5 pb-6 pt-4 md:hidden"
          >
            {searchField}
            <nav className="mt-4 flex flex-col gap-1 text-base font-semibold">
              <Link href="/" className="rounded-xl px-3 py-3 hover:bg-ink-100">
                Shop
              </Link>
              <Link href="/cart" className="rounded-xl px-3 py-3 hover:bg-ink-100">
                Cart{isLoggedIn && cartCount > 0 ? ` (${cartCount})` : ""}
              </Link>
              {!isLoggedIn ? (
                <>
                  <Link href="/login" className="rounded-xl px-3 py-3 hover:bg-ink-100">
                    Login
                  </Link>
                  <Link
                    href="/signup"
                    className="mt-2 rounded-full bg-ink px-5 py-3 text-center text-white"
                  >
                    Signup
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/account" className="rounded-xl px-3 py-3 hover:bg-ink-100">
                    My account
                  </Link>
                  <Link href="/account/orders" className="rounded-xl px-3 py-3 hover:bg-ink-100">
                    My orders
                  </Link>
                  {isAdmin && (
                    <Link href="/admin" className="rounded-xl px-3 py-3 hover:bg-ink-100">
                      Admin dashboard
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-xl px-3 py-3 text-left hover:bg-rhodo-100 hover:text-rhodo"
                  >
                    Logout
                  </button>
                </>
              )}
            </nav>
          </div>
        )}
      </header>
    </>
  );
}

export default Navbar;
